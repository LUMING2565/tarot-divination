import { ModelError, events } from '../src/ai/protocol.mjs';
import { PROVIDERS } from '../src/ai/providers.mjs';

const retryStatus = new Set([429, 500, 502, 503, 504]);
const presetURLs = {
  deepseek: ['https://api.deepseek.com', 'https://api.deepseek.com/v1'],
  qwen: ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'],
  openai: ['https://api.openai.com/v1'],
  siliconflow: ['https://api.siliconflow.cn/v1'],
};

function normalizeURL(raw) {
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.search || url.hash) throw new Error();
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    throw new ModelError('invalid_url', '请填写有效的 API Base URL。', 400);
  }
}

function allowedGateway(raw, env) {
  const configured = (env.TAROT_AI_ALLOWED_URLS ?? '').split(',').map((part) => part.trim().replace(/\/+$/, '')).filter(Boolean);
  return configured.includes(raw) || raw === env.TAROT_COMPATIBLE_BASE_URL?.trim().replace(/\/+$/, '');
}

export function buildTarget(settings, env) {
  const { provider, model, apiKey } = settings;
  if (!model || provider === 'demo') throw new ModelError('no_model', '请先在 AI 设置中选择模型。', 400);
  const isOllama = provider === 'ollama';
  const raw = normalizeURL(settings.baseURL || (provider === 'compatible' ? env.TAROT_COMPATIBLE_BASE_URL : ''));
  const trusted = presetURLs[provider]?.includes(raw) || (provider === 'compatible' && raw === env.TAROT_COMPATIBLE_BASE_URL?.trim().replace(/\/+$/, ''));
  if (isOllama) {
    const local = raw === 'http://127.0.0.1:11434/v1' || raw === 'http://localhost:11434/v1';
    if (!local || env.VERCEL || env.TAROT_ENABLE_LOCAL_OLLAMA !== 'true') {
      throw new ModelError('ollama_disabled', 'Ollama 需要在本机运行，并由本地代理显式启用。', 403);
    }
  } else if (!raw.startsWith('https://') || (!trusted && !allowedGateway(raw, env))) {
    throw new ModelError('base_url_not_allowed', '该 API 地址未在当前部署的服务端获授权。', 403);
  }

  const keyName = PROVIDERS[provider]?.keyName;
  const useServerKey = !apiKey && !isOllama && trusted && env.TAROT_ENABLE_SERVER_KEYS === 'true' && keyName && env[keyName];
  const key = apiKey || (useServerKey ? env[keyName] : '');
  if (!key && !isOllama) throw new ModelError('api_key_required', '需要自带 API Key，或由管理员为当前服务商启用服务端密钥。', 401);
  return { provider, endpoint: raw + '/chat/completions', key, usesServerKey: Boolean(useServerKey) };
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return undefined;
  const number = (value) => Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const input = number(usage.prompt_tokens);
  const output = number(usage.completion_tokens);
  const total = number(usage.total_tokens) ?? (input !== undefined && output !== undefined ? input + output : undefined);
  return input === undefined && output === undefined && total === undefined ? undefined : { input, output, total };
}

function statusError(status) {
  if (status === 401 || status === 403) return new ModelError('upstream_auth', '服务商拒绝了凭据或模型权限。请检查 API Key 和模型。', 401);
  if (status === 429) return new ModelError('rate_limit', '模型服务达到速率或配额限制，请稍后重试。', 429);
  if (status === 404) return new ModelError('model_not_found', '服务商找不到该模型或 API 路径。', 404);
  if (status === 400 || status === 422) return new ModelError('bad_parameters', '服务商无法使用当前参数，请检查模型名、流式设置和输出长度。', 400);
  return new ModelError('upstream_unavailable', '模型服务暂时无法响应，请稍后重试。');
}

export class ChatCompletionsAdapter {
  constructor(target, fetchImpl = fetch) {
    this.target = target;
    this.fetchImpl = fetchImpl;
  }

  testConnection(settings, signal) {
    const messages = [{ role: 'user', content: '请回复 OK。' }];
    return this.complete(messages, { ...settings, maxTokens: 96, stream: false }, signal, null, false);
  }

  generateInterpretation(messages, settings, signal, jsonMode = true) {
    return this.complete(messages, { ...settings, stream: false }, signal, null, jsonMode);
  }

  streamInterpretation(messages, settings, signal, onDelta, jsonMode = true) {
    return this.complete(messages, { ...settings, stream: true }, signal, onDelta, jsonMode);
  }

  async complete(messages, settings, signal, onDelta, jsonMode) {
    const { provider, endpoint, key } = this.target;
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const reasoning = provider === 'openai' && /^(o[1-9](?:-|$)|gpt-5(?:-|$))/i.test(settings.model);
    const body = { model: settings.model, messages, stream: settings.stream };
    body[reasoning ? 'max_completion_tokens' : 'max_tokens'] = settings.maxTokens;
    if (!reasoning) body.temperature = settings.temperature;
    if (settings.stream && ['openai', 'qwen', 'deepseek'].includes(provider)) body.stream_options = { include_usage: true };
    if (jsonMode && ['deepseek', 'openai', 'qwen'].includes(provider) && !reasoning) body.response_format = { type: 'json_object' };

    let usedRetry = false;
    let downgraded = false;
    for (;;) {
      let response;
      try {
        response = await this.fetchImpl(endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal, redirect: 'error' });
      } catch {
        if (signal.aborted) throw signal.reason;
        if (!usedRetry) { usedRetry = true; await pause(signal); continue; }
        throw new ModelError('network', '无法连接模型服务，请检查服务地址或网络。');
      }
      if (response.ok) {
        if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
          return this.readStream(response, settings, signal, onDelta);
        }
        const payload = await readJSON(response);
        const text = payload.choices?.[0]?.message?.content;
        return {
          text: this.verify(text, payload.choices?.[0]?.finish_reason),
          model: payload.model || settings.model, usage: normalizeUsage(payload.usage), streaming: false,
        };
      }
      if (!usedRetry && retryStatus.has(response.status)) {
        usedRetry = true;
        await response.body?.cancel().catch(() => undefined);
        await pause(signal);
        continue;
      }
      if (!downgraded && [400, 422].includes(response.status)) {
        const detail = await response.text().catch(() => '');
        const unsupported = /unsupported|not support|unknown|invalid|unrecognized|不支持/i.test(detail);
        if (unsupported && /stream_options|response_format|streaming|stream\b/i.test(detail)) {
          downgraded = true;
          if (/stream_options/i.test(detail)) delete body.stream_options;
          else if (/response_format/i.test(detail)) delete body.response_format;
          else { body.stream = false; delete body.stream_options; }
          continue;
        }
      } else await response.body?.cancel().catch(() => undefined);
      throw statusError(response.status);
    }
  }

  async readStream(response, settings, signal, onDelta) {
    let text = '';
    let model = settings.model;
    let usage;
    let finish;
    let closed = false;
    for await (const frame of events(response.body)) {
      if (signal.aborted) throw signal.reason;
      if (frame.data === '[DONE]') { closed = true; break; }
      let data;
      try { data = JSON.parse(frame.data); } catch { throw new ModelError('upstream_format', '服务商返回了无法读取的流式数据。'); }
      if (data.error || frame.event === 'error') throw new ModelError('stream_failed', '模型在流式生成期间返回了错误。');
      model = data.model || model;
      usage = normalizeUsage(data.usage) ?? usage;
      const choice = data.choices?.[0];
      finish = choice?.finish_reason ?? finish;
      const chunk = choice?.delta?.content;
      if (typeof chunk === 'string' && chunk) {
        text += chunk;
        if (text.length > 120000) throw new ModelError('response_too_large', '模型返回的内容超过长度限制。');
        onDelta?.(chunk);
      }
    }
    if (!closed && !finish) throw new ModelError('incomplete_stream', '模型连接中断，未收到完整内容。');
    return { text: this.verify(text, finish), model, usage, streaming: true };
  }

  verify(text, finish) {
    if (finish === 'length') throw new ModelError('output_limit', '模型输出达到长度限制。请增加最大输出长度后重试。');
    if (finish === 'content_filter') throw new ModelError('filtered', '模型服务过滤了生成内容。可以修改问题后重试。');
    if (typeof text !== 'string' || !text.trim()) throw new ModelError('no_content', '模型没有返回有效内容。');
    if (text.length > 120000) throw new ModelError('response_too_large', '模型返回的内容超过长度限制。');
    return text;
  }
}

async function readJSON(response) {
  try {
    const text = await response.text();
    if (text.length > 250000) throw new Error('size');
    return JSON.parse(text);
  } catch {
    throw new ModelError('upstream_format', '模型服务未返回可处理的内容。');
  }
}

function pause(signal) {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const done = () => { signal.removeEventListener('abort', aborted); resolve(); };
    const timer = setTimeout(done, 550);
    const aborted = () => { clearTimeout(timer); reject(signal.reason); };
    signal.addEventListener('abort', aborted, { once: true });
  });
}