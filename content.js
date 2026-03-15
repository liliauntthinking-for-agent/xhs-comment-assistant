// 小红书评论助手 - Content Script (悬浮窗，仅保留评论功能)

(function() {
  'use strict';
  if (window.__XHS_ASSISTANT_INJECTED__) return;
  window.__XHS_ASSISTANT_INJECTED__ = true;

  // 配置
  let CONFIG = {
    filterAllReplies: true,
    apiEndpoint: 'http://localhost:8081',
    apiToken: '',
    debug: true
  };

  // 加载保存的配置
  async function loadConfig() {
    try {
      const saved = await chrome.storage.sync.get(['filterAllReplies', 'apiEndpoint', 'apiToken']);
      if (saved.filterAllReplies !== undefined) CONFIG.filterAllReplies = saved.filterAllReplies;
      if (saved.apiEndpoint) CONFIG.apiEndpoint = saved.apiEndpoint;
      if (saved.apiToken) CONFIG.apiToken = saved.apiToken;
      log('配置已加载:', CONFIG);
    } catch(e) {
      log('加载配置失败:', e);
    }
  }

  function log(...args) { if (CONFIG.debug) console.log('[XHS助手]', ...args); }

  let currentComments = [];
  let isOpen = false;
  let container = null;

  // 注入回复函数
  function xhsInject(id, btn) {
    const cmt = currentComments.find(c => c.id === id);
    if (!cmt) return;
    const replyText = document.querySelector(`.xhs-cmt[data-id="${id}"] .xhs-reply-t`)?.textContent || '';
    if (!replyText) return;

    btn.disabled = true;
    btn.textContent = '✓ 已填入';

    const replyBtn = cmt.el.querySelector('.reply');
    if (replyBtn) replyBtn.click();

    setTimeout(() => {
      const input = document.querySelector('#content-textarea, [contenteditable="true"]');
      if (input) {
        if (input.contentEditable === 'true') {
          input.textContent = replyText;
        } else {
          input.value = replyText;
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.style.border = '2px solid #ff2442';
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showMsg('回复已填入', 's');
      } else {
        showMsg('找不到输入框', 'e');
        btn.disabled = false;
        btn.textContent = '✓ 确认并填入';
      }
    }, 500);
  }

  function showMsg(text, type) {
    const list = document.getElementById('xhs-list');
    if (!list) return;
    const div = document.createElement('div');
    div.className = 'xhs-msg ' + type;
    div.textContent = text;
    list.insertBefore(div, list.firstChild);
    setTimeout(() => div.remove(), 3000);
  }

  function getUser() {
    const el = document.querySelector('.author .name, .user-name');
    return el ? el.textContent.trim() : '';
  }

  function hasReply(parent) {
    const rc = parent.querySelector('.reply-container');
    if (!rc) return false;
    if (CONFIG.filterAllReplies) return rc.querySelectorAll('.comment-item-sub').length > 0;
    for (const sub of rc.querySelectorAll('.comment-item-sub')) {
      if (sub.querySelector('.tag')?.textContent === '作者') return true;
      if (sub.querySelector('.name')?.textContent.trim() === getUser()) return true;
    }
    return false;
  }

  function isMine(parent) {
    const user = getUser();
    const name = parent.querySelector('.author .name')?.textContent.trim();
    return user && name === user;
  }

  async function scrape() {
    const btn = document.getElementById('xhs-scrape');
    btn.disabled = true;
    log('开始抓取');

    const parents = document.querySelectorAll('.parent-comment');
    log('找到' + parents.length + '个父评论');

    const comments = [];
    const seen = new Set();

    for (const p of parents) {
      const name = p.querySelector('.author .name')?.textContent.trim();
      const text = p.querySelector('.content .note-text')?.textContent.trim();
      if (!name || !text || text.length < 2) continue;
      if (isMine(p)) { log('跳过自己:', name); continue; }
      if (hasReply(p)) { log('跳过已回复:', name); continue; }
      const id = (name + '_' + text.slice(0,20)).replace(/[^a-z0-9]/gi, '_');
      if (seen.has(id)) continue;
      seen.add(id);
      comments.push({ id, name, text, el: p });
    }

    currentComments = comments;
    log('有效评论:', comments.length);

    const list = document.getElementById('xhs-list');
    if (comments.length === 0) {
      list.innerHTML = '<div class="xhs-msg i">没有找到需要回复的评论</div>';
    } else {
      list.innerHTML = comments.map(c => `
        <div class="xhs-cmt" data-id="${c.id}">
          <div class="xhs-cmt-h"><div class="xhs-av">${c.name[0]}</div><span class="xhs-name">${c.name}</span></div>
          <div class="xhs-txt">${c.text}</div>
          <div class="xhs-reply" style="display:none"><div class="xhs-reply-l">💡 AI建议回复：</div><div class="xhs-reply-t" contenteditable="true"></div></div>
          <button class="xhs-ok" data-cid="${c.id}" disabled>✓ 确认并填入</button>
        </div>
      `).join('');
      
      // 先生成回复后才能点击填入
      list.querySelectorAll('.xhs-ok').forEach(btn => {
        btn.onclick = function() { 
          if (this.disabled) return;
          xhsInject(this.dataset.cid, this); 
        };
      });
      
      document.getElementById('xhs-gen').disabled = false;
      showMsg('找到 ' + comments.length + ' 条评论', 's');
    }

    btn.disabled = false;
  }

  async function generate() {
    const btn = document.getElementById('xhs-gen');
    btn.disabled = true;
    showMsg('正在生成回复...', 'i');

    try {
      const resp = await chrome.runtime.sendMessage({
        action: 'generateReplies',
        comments: currentComments
      });

      if (resp.success) {
        for (const r of resp.replies) {
          const cmt = document.querySelector(`.xhs-cmt[data-id="${r.commentId}"]`);
          if (cmt) {
            cmt.querySelector('.xhs-reply').style.display = 'block';
            cmt.querySelector('.xhs-reply-t').textContent = r.replyText;
            // 启用该评论的"确认并填入"按钮
            const okBtn = cmt.querySelector('.xhs-ok');
            if (okBtn) okBtn.disabled = false;
          }
        }
        showMsg('回复生成完成', 's');
      } else {
        showMsg('生成失败: ' + resp.error, 'e');
      }
    } catch(e) {
      showMsg('生成失败', 'e');
      log(e);
    }

    btn.disabled = false;
  }

  function createUI() {
    if (isOpen) return;
    isOpen = true;

    container = document.createElement('div');
    container.id = 'xhs-float';
    container.innerHTML = `
      <style>
        #xhs-float { position:fixed; top:100px; right:20px; width:360px; max-height:70vh; background:white; border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.15); z-index:99999; font-family:system-ui; overflow:hidden; }
        .xhs-h { background:#ff2442; color:white; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; cursor:move; }
        .xhs-h span { font-weight:600; }
        .xhs-h button { background:none; border:none; color:white; cursor:pointer; font-size:16px; padding:4px 8px; }
        .xhs-b { padding:12px; max-height:calc(70vh - 50px); overflow-y:auto; }
        .xhs-btns { display:flex; gap:8px; margin-bottom:12px; }
        .xhs-btns button { flex:1; padding:8px; border:none; border-radius:6px; cursor:pointer; font-size:13px; }
        .xhs-scrape { background:#ff2442; color:white; }
        .xhs-gen { background:#f0f0f0; color:#333; }
        .xhs-gen:disabled { opacity:0.5; }
        .xhs-cmt { background:#f5f5f5; border-radius:8px; padding:10px; margin-bottom:10px; }
        .xhs-cmt-h { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
        .xhs-av { width:28px; height:28px; border-radius:50%; background:linear-gradient(135deg,#667eea,#764ba2); color:white; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:bold; }
        .xhs-name { font-size:13px; font-weight:600; }
        .xhs-txt { font-size:12px; color:#666; margin-bottom:8px; }
        .xhs-reply { background:#fff0f2; border-left:3px solid #ff2442; padding:8px; border-radius:4px; margin-bottom:8px; }
        .xhs-reply-l { font-size:10px; color:#999; margin-bottom:4px; }
        .xhs-reply-t { font-size:12px; color:#333; min-height:16px; outline:none; }
        .xhs-ok { width:100%; padding:6px; background:#ff2442; color:white; border:none; border-radius:4px; font-size:12px; cursor:pointer; }
        .xhs-ok:disabled { background:#ccc; }
        .xhs-msg { padding:10px; border-radius:6px; margin-bottom:10px; text-align:center; font-size:13px; }
        .xhs-msg.s { background:#f0fff0; color:#2e7d32; }
        .xhs-msg.e { background:#fff0f0; color:#c62828; }
        .xhs-msg.i { background:#f0f0f0; color:#666; }
        .xhs-empty { text-align:center; padding:30px; color:#999; }
        .xhs-toggle { position:fixed; right:0; top:100px; width:36px; height:36px; background:#ff2442; color:white; border:none; border-radius:8px 0 0 8px; cursor:pointer; z-index:99998; font-size:16px; display:none; }
      </style>
      <div class="xhs-h">
        <span>📝 小红书评论助手</span>
        <div>
          <button onclick="document.getElementById('xhs-float').style.display='none'; document.getElementById('xhs-toggle').style.display='block'">−</button>
          <button onclick="document.getElementById('xhs-float').remove(); document.getElementById('xhs-toggle').remove(); window.__XHS_ASSISTANT_INJECTED__=false;">×</button>
        </div>
      </div>
      <div class="xhs-b">
        <div class="xhs-btns">
          <button class="xhs-scrape" id="xhs-scrape">🔍 抓取评论</button>
          <button class="xhs-gen" id="xhs-gen" disabled>✨ 生成回复</button>
        </div>
        <div id="xhs-list"><div class="xhs-empty">点击"抓取评论"开始</div></div>
      </div>
    `;

    const toggle = document.createElement('button');
    toggle.id = 'xhs-toggle';
    toggle.className = 'xhs-toggle';
    toggle.innerHTML = '💬';
    toggle.onclick = () => { container.style.display='block'; toggle.style.display='none'; };

    document.body.appendChild(container);
    document.body.appendChild(toggle);

    // 拖拽
    let drag=false, dx, dy;
    container.querySelector('.xhs-h').onmousedown = (e) => { drag=true; dx=e.clientX-container.getBoundingClientRect().left; dy=e.clientY-container.getBoundingClientRect().top; };
    document.onmousemove = (e) => { if(drag){ container.style.left=(e.clientX-dx)+'px'; container.style.top=(e.clientY-dy)+'px'; container.style.right='auto'; } };
    document.onmouseup = () => drag=false;

    document.getElementById('xhs-scrape').onclick = scrape;
    document.getElementById('xhs-gen').onclick = generate;

    return container;
  }

  // 启动
  loadConfig().then(() => {
    createUI();
    log('悬浮窗已创建');
  });
})();