// 小红书评论助手 - Popup Script (仅设置)

// 默认配置
const DEFAULT_CONFIG = {
  filterAllReplies: true,
  apiEndpoint: 'http://localhost:8081',
  apiToken: ''
};

// 当前配置
let CONFIG = { ...DEFAULT_CONFIG };

// 加载配置
async function loadConfig() {
  try {
    const saved = await chrome.storage.sync.get(['filterAllReplies', 'apiEndpoint', 'apiToken']);
    if (saved.filterAllReplies !== undefined) CONFIG.filterAllReplies = saved.filterAllReplies;
    if (saved.apiEndpoint) CONFIG.apiEndpoint = saved.apiEndpoint;
    if (saved.apiToken) CONFIG.apiToken = saved.apiToken;
    
    // 更新 UI
    updateUI();
  } catch(e) {
    console.error('加载配置失败:', e);
    showStatus('加载配置失败', 'error');
  }
}

// 保存配置
async function saveConfig() {
  try {
    await chrome.storage.sync.set({
      filterAllReplies: CONFIG.filterAllReplies,
      apiEndpoint: CONFIG.apiEndpoint,
      apiToken: CONFIG.apiToken
    });
    return true;
  } catch(e) {
    console.error('保存配置失败:', e);
    return false;
  }
}

// 更新 UI
function updateUI() {
  document.getElementById('setting-api').value = CONFIG.apiEndpoint;
  document.getElementById('setting-token').value = CONFIG.apiToken;
  document.getElementById('setting-filter').checked = CONFIG.filterAllReplies;
}

// 显示状态消息
function showStatus(text, type) {
  const msgEl = document.getElementById('status-msg');
  msgEl.textContent = text;
  msgEl.className = 'status-msg ' + (type === 'success' ? 'success' : 'error');
  
  setTimeout(() => {
    msgEl.className = 'status-msg';
  }, 3000);
}

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  await loadConfig();

  const btnSave = document.getElementById('btn-save');
  const btnReset = document.getElementById('btn-reset');

  // 保存设置
  btnSave.addEventListener('click', async () => {
    btnSave.disabled = true;
    btnSave.textContent = '保存中...';
    
    CONFIG.apiEndpoint = document.getElementById('setting-api').value.trim() || DEFAULT_CONFIG.apiEndpoint;
    CONFIG.apiToken = document.getElementById('setting-token').value.trim();
    CONFIG.filterAllReplies = document.getElementById('setting-filter').checked;
    
    const success = await saveConfig();
    
    if (success) {
      showStatus('✓ 设置已保存', 'success');
    } else {
      showStatus('✗ 保存失败', 'error');
    }
    
    btnSave.disabled = false;
    btnSave.textContent = '💾 保存设置';
  });

  // 重置
  btnReset.addEventListener('click', () => {
    CONFIG = { ...DEFAULT_CONFIG };
    updateUI();
    showStatus('已重置为默认值', 'success');
  });
});
