# 小红书评论助手 - 交接文档

## 项目概述

**项目名称**: 小红书评论助手  
**目录**: `~/.openclaw/workspace/xhs-comment-assistant`  
**类型**: Chrome 插件 (Manifest V3)  
**维护方式**: 交给 opencode 维护

---

## 功能说明

一个 Chrome 浏览器扩展，帮助小红书博主自动抓取笔记评论，通过 OpenClaw 调用 AI 生成个性化回复，人工确认后填入评论区。

### 核心流程

1. 博主打开小红书笔记页面
2. 点击插件悬浮窗的「抓取评论」按钮
3. 插件自动提取页面中未回复的评论
4. 点击「生成回复」调用 OpenClaw API
5. AI 生成回复后显示在悬浮窗中
6. 博主确认后点击「填入」，自动填入评论区输入框

---

## 文件结构

```
xhs-comment-assistant/
├── manifest.json          # Chrome 插件配置 (Manifest V3)
├── background.js          # Service Worker，处理 API 通信
├── content.js             # 内容脚本，注入悬浮窗和页面交互
├── content.css            # 悬浮窗样式
├── popup.html             # 插件设置弹窗 HTML
├── popup.js               # 插件设置弹窗逻辑
├── openclaw-bridge.js     # 本地 Node.js 服务，桥接 Chrome 扩展和 OpenClaw
└── icons/                 # 插件图标
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 各文件职责

### manifest.json
- Manifest V3 配置
- 权限：activeTab, storage, scripting
- host_permissions: xiaohongshu.com 和 localhost:8080
- content_scripts: 在 xiaohongshu.com/explore/* 页面注入

### background.js
- 与 OpenClaw API 通信的核心逻辑
- 监听来自 content.js 和 popup.js 的消息
- `generateReplies()` 函数：构建 prompt 并调用 API
- 解析 AI 回复并返回结构化数据

### content.js
- 注入悬浮窗 UI 到小红书页面
- `scrape()`: 抓取页面评论，过滤已回复和作者自己的评论
- `generate()`: 调用 background.js 生成回复
- `xhsInject()`: 将回复填入评论区输入框
- 支持拖拽悬浮窗

### popup.js / popup.html
- 插件图标点击后的设置弹窗
- 配置项：API Endpoint、API Token、过滤已回复评论
- 使用 chrome.storage.sync 持久化配置

### openclaw-bridge.js
- 独立的 Node.js 服务
- 监听 localhost:8081
- 接收来自 Chrome 扩展的 HTTP 请求
- 使用 `openclaw agent` CLI 命令与 OpenClaw 主 session 通信
- 需要 OPENCLAW_TOKEN 环境变量

---

## 运行依赖

### 1. OpenClaw Bridge 服务

```bash
# 启动桥接服务
cd ~/.openclaw/workspace/xhs-comment-assistant
node openclaw-bridge.js

# 服务运行在 http://localhost:8081
```

### 2. Chrome 扩展加载

1. 打开 Chrome → 扩展管理 → 开发者模式
2. 点击「加载已解压的扩展程序」
3. 选择 `xhs-comment-assistant` 目录

### 3. 配置

- 点击扩展图标，设置 API Endpoint 为 `http://localhost:8081`
- 如需认证，设置 API Token（目前未使用）

---

## 已知问题

### 1. openclaw-bridge.js 的 session 调用问题

**问题**: 使用 `openclaw agent --session-id "main"` 调用时，有时收不到回复或超时。

**临时方案**: 在 `handleChatCompletion` 中加了默认回复兜底。

**建议修复**: 
- 检查 OpenClaw CLI 版本和 token 配置
- 考虑改用 HTTP API 直接调用而非 CLI
- 增加重试机制和更好的错误处理

### 2. 小红书页面结构变化

小红书 DOM 结构可能更新，导致选择器失效。

**关键选择器**:
- `.parent-comment` - 父级评论容器
- `.author .name` - 用户名
- `.content .note-text` - 评论内容
- `#content-textarea, [contenteditable="true"]` - 回复输入框
- `.reply-container` - 回复列表容器
- `.comment-item-sub` - 子评论项

### 3. 序号解析问题

AI 回复有时会带序号（"1. xxx"），content.js 中已做处理去除。

---

## AI 人设 Prompt

在 `background.js` 的 `generateReplies()` 函数中：

```
你是小红书博主，需要回复以下评论。请为每条评论生成友好、真诚、有个性的回复。

要求：
1. 每条回复要针对评论内容个性化
2. 语气友好自然，像朋友聊天
3. 可以适当使用emoji
4. 回复要简短，不超过50字
5. 按原顺序返回回复

格式：每行一条回复，不要有多余文字
```

**注意**: openclaw-bridge.js 中有另一版人设 prompt（更详细的人设描述），但实际使用的是 background.js 中的版本。

---

## 维护建议

1. **优先级**: 修复 openclaw-bridge.js 的稳定性问题
2. **功能增强**: 
   - 支持批量回复（一次填入多条）
   - 支持自定义 AI 人设
   - 添加回复历史记录
3. **代码重构**:
   - 将 openclaw-bridge.js 改为使用 HTTP API 而非 CLI
   - 添加 TypeScript 类型定义
   - 增加单元测试

---

## 相关配置

### OpenClaw Token
- 当前使用: `c3c226950431bd31cf40b455dd5b85b1dea1fdd66223c12d`
- 位于 `openclaw-bridge.js` 中

### 端口配置
- Bridge 服务: `8081`
- 扩展默认: `8081`（可在 popup 设置中修改）

---

## 交接人备注

- 项目由 Claude 直接编写，未使用 opencode
- 代码量约 500 行，功能已可用但稳定性待优化
- 建议后续由 opencode 接手维护和迭代

---

生成时间: 2026-03-15
