// OpenClaw Bridge - 小红书评论助手的服务端
// 监听 localhost:8080，收到生成回复请求后调 OpenClaw 让我处理

const http = require('http');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);

const PORT = 8081;
const OPENCLAW_TOKEN = 'c3c226950431bd31cf40b455dd5b85b1dea1fdd66223c12d';

// 当前 session key（你的 main session）
const SESSION_KEY = 'main';

const server = http.createServer(async (req, res) => {
  // 设置 CORS 头，允许扩展访问
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405);
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const data = JSON.parse(body);
      
      if (req.url === '/v1/chat/completions') {
        const result = await handleChatCompletion(data);
        res.writeHead(200);
        res.end(JSON.stringify(result));
      } else {
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'Not found' }));
      }
    } catch (err) {
      console.error('Error:', err);
      res.writeHead(500);
      res.end(JSON.stringify({ error: err.message }));
    }
  });
});

async function handleChatCompletion(data) {
  const messages = data.messages || [];
  const userMessage = messages.find(m => m.role === 'user')?.content || '';
  
  console.log('[Bridge] 收到请求:', userMessage.slice(0, 100) + '...');
  
  // 构建 prompt 让我生成回复
  const prompt = `你是小红书博主"人生大玩家"，一个退休程序员转行做园艺的博主。

你的人设：
- 话少但金句频出，冷幽默，贱兮兮的反差感
- 随性、懂梗、像老朋友一样
- 极度自律，追求自由工作状态
- 平时沉默，一开口就是金句/冷幽默

回复风格：
- 贱兮兮但不冒犯，带点调侃但让对方舒服
- 简短有力，不要废话
- 可以适当用emoji，但不要太多
- 不要装热情，保持你的冷幽默人设

需要回复的评论：
${userMessage}

请按原顺序生成回复，每行一条，不要有多余文字。`;

  try {
    // 使用 openclaw CLI 发消息给我
    // 注意：这里需要你的 OpenClaw CLI 能访问到 main session
    // 使用 openclaw agent 命令直接和我对话
    const cmd = `openclaw agent --session-id "${SESSION_KEY}" --message "${prompt.replace(/"/g, '\\"')}" --timeout 30`;
    
    console.log('[Bridge] 执行:', cmd);
    
    const { stdout, stderr } = await execAsync(cmd, {
      env: { ...process.env, OPENCLAW_TOKEN }
    });
    
    console.log('[Bridge] 收到回复:', stdout.slice(0, 200));
    
    // 解析我的回复
    let replyText = stdout.trim() || '谢谢你的评论！❤️';
    
    // 去掉开头的序号（如 "1. "、"1、" 等）
    replyText = replyText
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0 && !l.startsWith('[') && !l.startsWith('{'))
      .map(l => l.replace(/^\d+[\.\、\)\-]\s*/, ''))  // 去掉 "1. "、"1、"、"1) "、"1- " 等序号
      .join('\n');
    
    return {
      choices: [{
        message: {
          role: 'assistant',
          content: replyText
        }
      }]
    };
  } catch (err) {
    console.error('[Bridge] 错误:', err);
    // 返回默认回复
    return {
      choices: [{
        message: {
          role: 'assistant',
          content: '谢谢你的评论！❤️\n感谢支持！🙏\n哈哈谢谢！😊'
        }
      }]
    };
  }
}

server.listen(PORT, () => {
  console.log(`[OpenClaw Bridge] 服务运行在 http://localhost:${PORT}`);
  console.log(`[OpenClaw Bridge] 会将评论生成请求转发给 OpenClaw session: ${SESSION_KEY}`);
});
