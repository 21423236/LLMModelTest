# Local LLM Chat Tool

一个本地运行的简单网页工具，用来测试三类接口格式：

- OpenAI-compatible
- OpenAI Responses
- Anthropic

支持填写 `Base URL`、`API Key`、`Model` 后直接发送对话并接收回复。

## 文件结构

```text
index.html
style.css
app.js
README.md
```

## 使用方法

1. 直接打开 `index.html`
2. 选择接口格式
3. 填写 `Base URL`、`API Key`、`Model`
4. 可选填写 `System Prompt`、`temperature`、`max_tokens`
5. 在输入框里输入消息并点击 `发送`

## 如果直接打开遇到请求失败

有些浏览器或接口网关会对 `file://` 页面请求有额外限制。这时建议在当前目录启动本地静态服务。

### 方案 1: Python

```bash
python -m http.server 8000
```

然后访问：`http://localhost:8000`

### 方案 2: Node.js

```bash
npx serve .
```

## Provider 说明

### 1. OpenAI-compatible

- 默认请求路径：`/v1/chat/completions`
- 如果 `Base URL` 只填主域名，例如 `https://api.openai.com`，程序会自动补完整路径
- 如果 `Base URL` 已经是 API 根路径并以 `/v1` 结尾，例如 `http://codex.kalin.asia/codex/v1`，程序会自动补成 `/chat/completions`
- 如果你直接填完整接口地址，例如 `https://example.com/v1/chat/completions`，程序会直接使用这个地址

请求头示例：

```http
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json
```

### 2. OpenAI Responses

- 默认请求路径：`/v1/responses`
- 如果 `Base URL` 只填主域名，例如 `https://api.openai.com`，程序会自动补完整路径
- 如果 `Base URL` 已经是 API 根路径并以 `/v1` 结尾，程序会自动补成 `/responses`
- 如果你直接填完整接口地址，例如 `https://example.com/v1/responses`，程序会直接使用这个地址
- 请求体使用官方 `responses` 结构：`input` 为消息数组，`System Prompt` 会映射为 `instructions`
- 页面里的 `max_tokens` 输入项会映射为 `max_output_tokens`

请求头示例：

```http
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json
```

### 3. Anthropic

- 默认请求路径：`/v1/messages`
- 如果 `Base URL` 只填主域名，例如 `https://api.anthropic.com`，程序会自动补完整路径
- 如果你直接填完整接口地址，例如 `https://example.com/v1/messages`，程序会直接使用这个地址

请求头示例：

```http
x-api-key: YOUR_API_KEY
anthropic-version: 2023-06-01
Content-Type: application/json
```

## 本地保存策略

程序会保存以下配置到 `localStorage`：

- Provider
- Base URL
- Model
- System Prompt
- temperature
- max_tokens

不会保存：

- API Key

刷新页面后，需要重新输入 API Key。

## 当前支持范围

- 文本多轮对话
- OpenAI 兼容消息格式
- OpenAI Responses 格式
- Anthropic 消息格式
- 基础错误提示

## 暂未支持

- 流式输出
- 图片输入
- 文件上传
- 工具调用 / function calling

## 常见问题

### 1. 401 认证失败

请检查：

- API Key 是否正确
- 是否填错了 Provider
- 是否使用了错误的网关

### 2. 404 接口不存在

请检查：

- `Base URL` 是否正确
- 该服务是否真的兼容 `/v1/chat/completions`、`/v1/responses` 或 `/v1/messages`

### 3. 429 请求过多

通常表示：

- 触发限流
- 额度不足
- 模型当前不可用

## 后续可扩展方向

1. 增加流式输出
2. 增加会话导出
3. 增加多配置保存
4. 增加代理和自定义请求头
