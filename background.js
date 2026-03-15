// 小红书评论助手 - Background Script
// 负责：与OpenClaw API通信、存储配置

chrome.runtime.onInstalled.addListener(() => {
  console.log('[XHS助手] 扩展已安装');
  
  // 初始化默认配置
  chrome.storage.sync.get(['apiEndpoint', 'apiToken'], (result) => {
    if (!result.apiEndpoint) {
      chrome.storage.sync.set({
        apiEndpoint: 'http://localhost:8081',
        apiToken: ''
      });
    }
  });
});

// 监听来自content script和popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[XHS助手 Background] 收到消息:', request.action);
  
  switch (request.action) {
    case 'generateReplies':
      generateReplies(request.comments)
        .then(replies => sendResponse({ success: true, replies }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true; // 异步响应
      
    case 'getSettings':
      chrome.storage.sync.get(['apiEndpoint', 'apiToken'], (result) => {
        sendResponse({ success: true, settings: result });
      });
      return true;
      
    case 'saveSettings':
      chrome.storage.sync.set({
        apiEndpoint: request.apiEndpoint,
        apiToken: request.apiToken
      }, () => {
        sendResponse({ success: true });
      });
      return true;
      
    default:
      sendResponse({ success: false, error: '未知操作' });
  }
});

// 调用OpenClaw API生成回复
async function generateReplies(comments) {
  // 获取配置
  const settings = await chrome.storage.sync.get(['apiEndpoint', 'apiToken']);
  const apiEndpoint = settings.apiEndpoint || 'http://localhost:8081';
  const apiToken = settings.apiToken || '';
  
  // 构建prompt
  const commentsText = comments.map((c, i) => 
    `${i + 1}. ${c.username}: "${c.text}"`
  ).join('\n');
  
  const prompt = `你是小红书博主，需要回复以下评论。请为每条评论生成友好、真诚、有个性的回复。

评论列表：
${commentsText}

要求：
1. 每条回复要针对评论内容个性化
2. 语气友好自然，像朋友聊天
3. 可以适当使用emoji
4. 回复要简短，不超过50字
5. 按原顺序返回回复

请按以下格式返回（只返回回复内容，每行一条）：
回复1内容
回复2内容
...`;

  // 调用API
  try {
    const response = await fetch(`${apiEndpoint}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiToken ? `Bearer ${apiToken}` : ''
      },
      body: JSON.stringify({
        model: 'default',
        messages: [
          { role: 'system', content: '你是小红书博主助手，擅长写真诚友好的评论回复。' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7
      })
    });
    
    if (!response.ok) {
      throw new Error(`API请求失败: ${response.status}`);
    }
    
    const data = await response.json();
    const aiResponse = data.choices?.[0]?.message?.content || '';
    
    // 解析回复（按行分割）
    const replies = aiResponse
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .slice(0, comments.length);
    
    // 如果回复数量不够，补充默认回复
    while (replies.length < comments.length) {
      replies.push('谢谢你的评论！❤️');
    }
    
    return replies.map((text, index) => ({
      commentId: comments[index].id,
      replyText: text
    }));
    
  } catch (error) {
    console.error('[XHS助手] API调用失败:', error);
    
    // 返回默认回复
    return comments.map(c => ({
      commentId: c.id,
      replyText: '谢谢你的评论！❤️'
    }));
  }
}
