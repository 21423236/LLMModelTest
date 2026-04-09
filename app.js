const STORAGE_KEY = "local-llm-chat-config";
const ANTHROPIC_VERSION = "2023-06-01";
const providerPresets = {
  openai: {
    label: "OpenAI-compatible",
    baseUrl: "https://api.openai.com",
    path: "/v1/chat/completions",
    hint: "OpenAI-compatible: 默认会请求 /v1/chat/completions。Base URL 可填主域名，也可填以 /v1 结尾的 API 根路径。",
  },
  openaiResponses: {
    label: "OpenAI Responses",
    baseUrl: "https://api.openai.com",
    path: "/v1/responses",
    hint: "OpenAI Responses: 默认会请求 /v1/responses。请求体使用 input，max_tokens 会映射为 max_output_tokens。",
  },
  anthropic: {
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    path: "/v1/messages",
    hint: "Anthropic: 默认会请求 /v1/messages。Base URL 填主域名，例如 https://api.anthropic.com 或你的代理地址。",
  },
};

const state = {
  messages: [],
  isLoading: false,
};

const elements = {
  provider: document.getElementById("provider"),
  baseUrl: document.getElementById("base-url"),
  apiKey: document.getElementById("api-key"),
  model: document.getElementById("model"),
  temperature: document.getElementById("temperature"),
  maxTokens: document.getElementById("max-tokens"),
  systemPrompt: document.getElementById("system-prompt"),
  providerHint: document.getElementById("provider-hint"),
  configForm: document.getElementById("config-form"),
  chatForm: document.getElementById("chat-form"),
  userInput: document.getElementById("user-input"),
  messages: document.getElementById("messages"),
  clearChat: document.getElementById("clear-chat"),
  statusBanner: document.getElementById("status-banner"),
  requestState: document.getElementById("request-state"),
  sendButton: document.getElementById("send-button"),
  messageTemplate: document.getElementById("message-template"),
};

init();

function init() {
  hydrateConfig();
  updateProviderHint();
  renderMessages();

  elements.provider.addEventListener("change", handleProviderChange);
  elements.configForm.addEventListener("input", persistConfig);
  elements.chatForm.addEventListener("submit", handleSend);
  elements.clearChat.addEventListener("click", clearConversation);
}

function hydrateConfig() {
  const saved = readSavedConfig();
  const provider = providerPresets[saved.provider] ? saved.provider : "openai";

  elements.provider.value = provider;
  elements.baseUrl.value = saved.baseUrl || providerPresets[provider].baseUrl;
  elements.model.value = saved.model || "";
  elements.temperature.value = saved.temperature || "";
  elements.maxTokens.value = saved.maxTokens || "";
  elements.systemPrompt.value = saved.systemPrompt || "";
}

function readSavedConfig() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistConfig() {
  const config = getConfig();

  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      provider: config.provider,
      baseUrl: config.baseUrl,
      model: config.model,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
      systemPrompt: config.systemPrompt,
    })
  );
}

function handleProviderChange() {
  const preset = providerPresets[elements.provider.value];

  if (!elements.baseUrl.value.trim() || Object.values(providerPresets).some((provider) => elements.baseUrl.value === provider.baseUrl)) {
    elements.baseUrl.value = preset.baseUrl;
  }

  updateProviderHint();
  persistConfig();
}

function updateProviderHint() {
  const preset = providerPresets[elements.provider.value];
  elements.providerHint.textContent = `${preset.hint} API Key 不会保存到 localStorage。`;
}

function getConfig() {
  return {
    provider: elements.provider.value,
    baseUrl: elements.baseUrl.value.trim(),
    apiKey: elements.apiKey.value.trim(),
    model: elements.model.value.trim(),
    temperature: parseOptionalNumber(elements.temperature.value),
    maxTokens: parseOptionalInteger(elements.maxTokens.value),
    systemPrompt: elements.systemPrompt.value.trim(),
  };
}

function parseOptionalNumber(value) {
  if (!value.trim()) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseOptionalInteger(value) {
  if (!value.trim()) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function clearConversation() {
  state.messages = [];
  hideStatus();
  renderMessages();
}

async function handleSend(event) {
  event.preventDefault();

  if (state.isLoading) {
    return;
  }

  const config = getConfig();
  const userText = elements.userInput.value.trim();

  try {
    validateBeforeSend(config, userText);
  } catch (error) {
    showStatus(error.message, "error");
    return;
  }

  const userMessage = { role: "user", content: userText };
  state.messages.push(userMessage);
  elements.userInput.value = "";
  hideStatus();
  renderMessages();
  setLoading(true);

  try {
    const conversation = buildConversation(config);
    const reply = await sendChatRequest(config, conversation);
    state.messages.push({ role: "assistant", content: reply });
    renderMessages();
  } catch (error) {
    showStatus(error.message, "error");
    state.messages.push({ role: "error", content: error.message });
    renderMessages();
  } finally {
    setLoading(false);
  }
}

function validateBeforeSend(config, userText) {
  if (!config.baseUrl) {
    throw new Error("请先填写 Base URL。");
  }
  if (!config.apiKey) {
    throw new Error("请先填写 API Key。该值不会保存到本地。");
  }
  if (!config.model) {
    throw new Error("请先填写 Model。");
  }
  if (!userText) {
    throw new Error("请输入要发送的消息。");
  }
}

function buildConversation(config) {
  const messages = [];

  if (config.systemPrompt) {
    messages.push({ role: "system", content: config.systemPrompt });
  }

  messages.push(...state.messages.filter((message) => message.role === "user" || message.role === "assistant"));
  return messages;
}

async function sendChatRequest(config, messages) {
  if (config.provider === "anthropic") {
    return sendAnthropicMessage(config, messages);
  }

  if (config.provider === "openaiResponses") {
    return sendOpenAIResponses(config, messages);
  }

  return sendOpenAIMessage(config, messages);
}

async function sendOpenAIMessage(config, messages) {
  const url = buildEndpointUrl(config.provider, config.baseUrl, providerPresets[config.provider].path);
  const body = buildOpenAIRequestBody(config, messages);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(buildApiErrorMessage(response.status, payload));
  }

  const content = payload?.choices?.[0]?.message?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content.map((item) => item?.text || "").join("\n").trim();
  }

  const reasoningContent = payload?.choices?.[0]?.message?.reasoning_content;

  if (typeof reasoningContent === "string" && reasoningContent.trim()) {
    return `[reasoning_content]\n${reasoningContent.trim()}`;
  }

  if (Array.isArray(reasoningContent)) {
    const joinedReasoning = reasoningContent.map((item) => item?.text || "").join("\n").trim();

    if (joinedReasoning) {
      return `[reasoning_content]\n${joinedReasoning}`;
    }
  }

  throw new Error("OpenAI 接口请求成功，但响应里没有可解析的 assistant 文本内容。可能是网关实现问题。");
}

function buildOpenAIRequestBody(config, messages) {
  const body = {
    model: config.model,
    messages,
  };

  if (config.temperature !== undefined) {
    body.temperature = config.temperature;
  }
  if (config.maxTokens !== undefined) {
    body.max_tokens = config.maxTokens;
  }

  return body;
}

function buildOpenAIResponsesRequestBody(config, messages) {
  const systemInstructions = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const body = {
    model: config.model,
    input: messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role,
        content: [
          {
            type: "input_text",
            text: message.content,
          },
        ],
      })),
  };

  if (systemInstructions) {
    body.instructions = systemInstructions;
  }
  if (config.temperature !== undefined) {
    body.temperature = config.temperature;
  }
  if (config.maxTokens !== undefined) {
    body.max_output_tokens = config.maxTokens;
  }

  return body;
}

async function sendOpenAIResponses(config, messages) {
  const url = buildEndpointUrl(config.provider, config.baseUrl, providerPresets[config.provider].path);
  const body = buildOpenAIResponsesRequestBody(config, messages);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(buildApiErrorMessage(response.status, payload));
  }

  return extractOpenAIResponsesText(payload);
}

function extractOpenAIResponsesText(payload) {
  if (typeof payload?.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const output = Array.isArray(payload?.output) ? payload.output : [];
  const textParts = [];

  output.forEach((item) => {
    if (item?.type !== "message" || !Array.isArray(item.content)) {
      return;
    }

    item.content.forEach((contentItem) => {
      if (contentItem?.type === "output_text" && typeof contentItem.text === "string" && contentItem.text.trim()) {
        textParts.push(contentItem.text.trim());
      }
    });
  });

  if (textParts.length > 0) {
    return textParts.join("\n");
  }

  throw new Error("OpenAI Responses 接口请求成功，但响应里没有可解析的输出文本。");
}

async function sendAnthropicMessage(config, messages) {
  const url = buildEndpointUrl(config.provider, config.baseUrl, providerPresets.anthropic.path);
  const systemMessages = messages.filter((message) => message.role === "system").map((message) => message.content);
  const conversation = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role, content: message.content }));

  const body = {
    model: config.model,
    messages: conversation,
    max_tokens: config.maxTokens ?? 1024,
  };

  if (systemMessages.length > 0) {
    body.system = systemMessages.join("\n\n");
  }
  if (config.temperature !== undefined) {
    body.temperature = config.temperature;
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify(body),
  });

  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    throw new Error(buildApiErrorMessage(response.status, payload));
  }

  const content = Array.isArray(payload?.content)
    ? payload.content.filter((item) => item?.type === "text").map((item) => item.text).join("\n")
    : "";

  if (content) {
    return content;
  }

  throw new Error("Anthropic 响应中未找到可解析的文本内容。");
}

function buildEndpointUrl(provider, baseUrl, defaultPath) {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  const lowerBase = normalizedBase.toLowerCase();

  if (lowerBase.endsWith("/v1/chat/completions") || lowerBase.endsWith("/v1/messages") || lowerBase.endsWith("/v1/responses")) {
    return normalizedBase;
  }

  if (provider === "openai" && lowerBase.endsWith("/v1")) {
    return `${normalizedBase}/chat/completions`;
  }
  if (provider === "openaiResponses" && lowerBase.endsWith("/v1")) {
    return `${normalizedBase}/responses`;
  }

  return `${normalizedBase}${defaultPath}`;
}

async function parseJsonResponse(response) {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`接口返回了非 JSON 内容，状态码 ${response.status}。原始响应片段: ${text.slice(0, 200)}`);
  }
}

function buildApiErrorMessage(status, payload) {
  const detail = payload?.error?.message || payload?.error?.type || payload?.message || payload?.detail;
  const statusText = resolveStatusMessage(status);
  return detail ? `${statusText} ${detail}` : statusText;
}

function resolveStatusMessage(status) {
  if (status === 401) {
    return "认证失败(401)。请检查 API Key 是否正确。";
  }
  if (status === 403) {
    return "请求被拒绝(403)。请检查账号权限、模型权限或网关策略。";
  }
  if (status === 404) {
    return "接口不存在(404)。请检查 Base URL 和请求路径是否正确。";
  }
  if (status === 429) {
    return "请求过多(429)。可能触发了限流或额度限制。";
  }
  if (status >= 500) {
    return `服务端错误(${status})。`;
  }
  return `请求失败(${status})。`;
}

function setLoading(isLoading) {
  state.isLoading = isLoading;
  elements.sendButton.disabled = isLoading;
  elements.clearChat.disabled = isLoading;
  elements.requestState.textContent = isLoading ? "请求中..." : "空闲";
}

function showStatus(message, tone = "info") {
  elements.statusBanner.textContent = message;
  elements.statusBanner.classList.remove("hidden");
  elements.statusBanner.style.borderColor = tone === "error" ? "rgba(255, 125, 125, 0.35)" : "rgba(124, 156, 255, 0.2)";
  elements.statusBanner.style.background = tone === "error" ? "rgba(255, 125, 125, 0.08)" : "rgba(124, 156, 255, 0.1)";
}

function hideStatus() {
  elements.statusBanner.textContent = "";
  elements.statusBanner.classList.add("hidden");
}

function renderMessages() {
  elements.messages.innerHTML = "";

  if (state.messages.length === 0) {
    const empty = document.createElement("article");
    empty.className = "message system";
    empty.innerHTML = "<div class=\"message-meta\">提示</div><div class=\"message-body\">填写左侧配置后，在下方输入消息并点击发送。</div>";
    elements.messages.appendChild(empty);
    return;
  }

  state.messages.forEach((message) => {
    const node = elements.messageTemplate.content.firstElementChild.cloneNode(true);
    node.classList.add(message.role);
    node.querySelector(".message-meta").textContent = messageRoleLabel(message.role);
    node.querySelector(".message-body").textContent = message.content;
    elements.messages.appendChild(node);
  });

  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function messageRoleLabel(role) {
  if (role === "user") {
    return "你";
  }
  if (role === "assistant") {
    return "助手";
  }
  if (role === "error") {
    return "错误";
  }
  return "系统";
}
