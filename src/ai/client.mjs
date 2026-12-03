import { DEFAULT_SETTINGS, normalizeSettings, PROVIDERS } from './providers.mjs';
import { ModelError, events } from './protocol.mjs';

export { DEFAULT_SETTINGS, PROVIDERS };
const storageKey = 'tarot-ai:model-settings';
let sessionKey = '';

function browserStore() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function loadSettings(storage = browserStore()) {
  try {
    const raw = JSON.parse(storage?.getItem(storageKey) ?? 'null');
    return normalizeSettings({ ...DEFAULT_SETTINGS, ...raw, apiKey: sessionKey });
  } catch {
    return { ...DEFAULT_SETTINGS, apiKey: sessionKey };
  }
}

export function saveSettings(settings, storage = browserStore()) {
  const { apiKey, ...preferences } = normalizeSettings(settings);
  if (preferences.baseURL) {
    let url;
    try { url = new URL(preferences.baseURL); } catch { throw new ModelError('invalid_url', '请输入有效的 API Base URL。', 400); }
    if (url.username || url.password || url.search || url.hash) throw new ModelError('invalid_url', 'API Base URL 只填写服务根地址。请把密钥填入独立的 API Key 字段。', 400);
  }
  if (!storage) throw new ModelError('unavailable_storage', '浏览器存储不可用。', 400);
  try {
    storage.setItem(storageKey, JSON.stringify(preferences));
    storage.removeItem('deepseek_api_key');
    sessionKey = settings.provider === 'demo' ? '' : apiKey;
    return { ...preferences, apiKey: sessionKey };
  } catch {
    throw new ModelError('unavailable_storage', '无法保存模型配置。', 400);
  }
}

export function resetSettings(storage = browserStore()) {
  return saveSettings(DEFAULT_SETTINGS, storage);
}

/**
 * @param {string} action
 * @param {object} input
 * @param {object} settings
 * @param {{ onDelta?: (chunk: string) => void, signal?: AbortSignal, initialSummary?: string }} options
 */
async function request(action, input, settings, { onDelta, signal, initialSummary } = {}) {
  let response;
  try {
    response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...input, settings: normalizeSettings(settings), initialSummary }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ModelError('network', '无法连接当前站点的 AI 代理。');
  }
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('application/json')) {
    const payload = await response.json();
    if (!response.ok || payload.error) throw new ModelError(payload.error?.code || 'proxy', payload.error?.message || 'AI 代理返回了错误。', response.status);
    return payload;
  }
  if (!response.ok || !type.includes('text/event-stream')) throw new ModelError('proxy_unavailable', '当前站点的 AI 代理不可用。', response.status);

  for await (const entry of events(response.body)) {
    const payload = JSON.parse(entry.data);
    if (entry.event === 'delta') onDelta?.(payload.text);
    if (entry.event === 'error') throw new ModelError(payload.code, payload.message);
    if (entry.event === 'result') return payload;
  }
  throw new ModelError('incomplete_stream', '模型连接中断，未收到完整解读。');
}

/** @param {Parameters<typeof request>[3]} [options] */
export function generateInterpretation(reading, settings, options) {
  return request('interpret', { reading }, settings, options);
}

/** @param {Parameters<typeof request>[3]} [options] */
export function streamInterpretation(reading, settings, options) {
  return generateInterpretation(reading, { ...settings, stream: true }, options);
}

/** @param {Parameters<typeof request>[3]} [options] */
export function followUp(reading, messages, settings, options) {
  const recent = messages.slice(-13).map(({ role, content }) => ({
    role, content: content.slice(0, role === 'assistant' ? 3200 : 800),
  }));
  return request('followup', { reading, messages: recent }, settings, options);
}

/** @param {Parameters<typeof request>[3]} [options] */
export function testConnection(settings, options) {
  return request('test', {}, settings, options);
}