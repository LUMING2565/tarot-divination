export const PROVIDERS = Object.freeze({
  demo: { name: '演示模式', baseURL: '', model: '' },
  deepseek: { name: 'DeepSeek', baseURL: 'https://api.deepseek.com', model: 'deepseek-flash', keyName: 'DEEPSEEK_API_KEY' },
  qwen: { name: '通义千问 · DashScope', baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', keyName: 'DASHSCOPE_API_KEY' },
  openai: { name: 'OpenAI', baseURL: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', keyName: 'OPENAI_API_KEY' },
  compatible: { name: 'OpenAI-compatible', baseURL: '', model: '', keyName: 'TAROT_COMPATIBLE_API_KEY' },
  ollama: { name: 'Ollama · 本地', baseURL: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
  siliconflow: { name: 'SiliconFlow', baseURL: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3', keyName: 'SILICONFLOW_API_KEY' },
});

export const DEFAULT_SETTINGS = Object.freeze({ provider: 'demo', baseURL: '', apiKey: '', model: '', temperature: 0.65, maxTokens: 6500, stream: true });

export function normalizeSettings(input = {}) {
  const provider = typeof input?.provider === 'string' && Object.hasOwn(PROVIDERS, input.provider) ? input.provider : 'demo';
  const defaults = PROVIDERS[provider];
  const trim = (value, fallback, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : fallback;
  const number = (value, low, high, fallback) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
  return {
    provider,
    baseURL: trim(input?.baseURL, defaults.baseURL, 600) || defaults.baseURL,
    model: trim(input?.model, defaults.model, 120) || defaults.model,
    apiKey: trim(input?.apiKey, '', 1000),
    temperature: number(input?.temperature, 0, 2, DEFAULT_SETTINGS.temperature),
    maxTokens: Math.round(number(input?.maxTokens, 128, 16384, DEFAULT_SETTINGS.maxTokens)),
    stream: typeof input?.stream === 'boolean' ? input.stream : DEFAULT_SETTINGS.stream,
  };
}