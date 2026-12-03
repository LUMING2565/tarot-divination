import { ChatCompletionsAdapter, buildTarget } from './adapter.mjs';
import { normalizeSettings } from '../src/ai/providers.mjs';
import { ModelError } from '../src/ai/protocol.mjs';
import { interpretationPrompt, followupPrompt, parseInterpretation } from '../src/ai/prompts.mjs';
import { readingContext } from '../src/tarot/index.js';

const BODY_LIMIT = 96 * 1024;
const actions = new Set(['test', 'interpret', 'followup']);

async function requestBody(req) {
  if (!String(req.headers['content-type']).startsWith('application/json')) throw new ModelError('content_type', '需要 JSON 请求。', 415);
  const oversized = () => new ModelError('payload_size', '请求内容超过长度限制。', 413);
  if (Number(req.headers['content-length']) > BODY_LIMIT) throw oversized();
  let raw;
  if (req.body !== undefined) raw = typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? JSON.stringify(req.body) : String(req.body);
  else {
    const chunks = [];
    let count = 0;
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      count += bytes.length;
      if (count > BODY_LIMIT) throw oversized();
      chunks.push(bytes);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.byteLength(raw) > BODY_LIMIT) throw oversized();
  let body;
  try { body = JSON.parse(raw); } catch { throw new ModelError('bad_json', '无法读取请求。', 400); }
  if (!body || !actions.has(body.action) || !body.settings || typeof body.settings !== 'object') throw new ModelError('bad_request', '缺少有效的 AI 操作与配置。', 400);
  return body;
}

function sanitizeMessages(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.at(-1)?.role !== 'user') throw new ModelError('invalid_messages', '请输入一个追问。', 400);
  const tail = raw.slice(-13);
  if (tail[0].role === 'assistant') tail.shift();
  if (tail.some((message, index) => !message || message.role !== (index % 2 ? 'assistant' : 'user') || typeof message.content !== 'string' || !message.content.trim() || message.content.length > (message.role === 'user' ? 800 : 12000))) {
    throw new ModelError('invalid_messages', '对话内容格式不正确或长度超出限制。', 400);
  }
  return tail.map(({ role, content }) => ({ role, content }));
}

function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

function packResult(action, completion, count, elapsedMs) {
  const meta = { source: 'ai', model: completion.model, usage: completion.usage, elapsedMs, streaming: completion.streaming };
  if (action === 'test') return { ok: true, ...meta };
  if (action === 'followup') {
    if (completion.text.length > 12000) throw new ModelError('response_too_large', '追问回复过长。请降低最大输出长度。');
    return { message: completion.text.trim(), ...meta };
  }
  const interpretation = parseInterpretation(completion.text, count);
  if (!interpretation) throw new ModelError('invalid_interpretation', '模型未返回顺序和结构完整的解读，请重试或更换模型。');
  return { interpretation, ...meta };
}

/** Shared Node handler for Vite and the Vercel Serverless Function. */
export function createAIMiddleware(env = process.env, { fetchImpl = fetch } = {}) {
  const requests = new Map();

  function limitServerKey(req) {
    const now = Date.now();
    const ip = (env.VERCEL ? req.headers['x-vercel-forwarded-for'] : undefined) || req.socket?.remoteAddress || 'anonymous';
    const maximum = Math.min(60, Math.max(1, Number(env.TAROT_SERVER_KEY_REQUESTS_PER_MINUTE) || 6));
    for (const [address, item] of requests) if (now >= item.until) requests.delete(address);
    let current = requests.get(ip);
    if (!current) {
      if (requests.size >= 4000) throw new ModelError('proxy_busy', '站点模型请求繁忙，请稍后重试。', 429);
      current = { count: 0, until: now + 60_000 };
      requests.set(ip, current);
    }
    if (++current.count > maximum) throw new ModelError('rate_limit', '站点模型请求过于频繁，请稍后再试。', 429);
  }

  return async function ai(req, res) {
    const started = performance.now();
    const disconnected = new AbortController();
    const timeout = AbortSignal.timeout(50_000);
    const signal = AbortSignal.any([disconnected.signal, timeout]);
    const abort = () => { if (!res.writableEnded) disconnected.abort(); };
    res.once('close', abort);
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    function write(event, payload) {
      if (!res.writable || res.writableEnded || disconnected.signal.aborted) return;
      if (!res.headersSent) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }
      res.write('event: ' + event + '\ndata: ' + JSON.stringify(payload) + '\n\n');
    }
    function json(status, payload) {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(payload));
    }

    try {
      if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); throw new ModelError('method', '此接口只接受 POST。', 405); }
      if (!sameOrigin(req)) throw new ModelError('origin', '此网站只允许同源 AI 请求。', 403);
      const body = await requestBody(req);
      const settings = normalizeSettings(body.settings);
      const target = buildTarget(settings, env);
      if (target.usesServerKey) limitServerKey(req);
      const adapter = new ChatCompletionsAdapter(target, fetchImpl);
      let completion;
      let count = 0;
      if (body.action === 'test') completion = await adapter.testConnection(settings, signal);
      else {
        let context;
        try { context = readingContext(body.reading); } catch { throw new ModelError('reading_invalid', '问题、牌阵或牌位不完整。', 400); }
        count = context.cards.length;
        const follow = body.action === 'followup';
        const initialSummary = typeof body.initialSummary === 'string' ? body.initialSummary.slice(0, 4500) : undefined;
        const messages = follow ? followupPrompt(context, sanitizeMessages(body.messages), initialSummary) : interpretationPrompt(context);
        const effective = follow ? { ...settings, maxTokens: Math.min(settings.maxTokens, 2200) } : settings;
        completion = settings.stream
          ? await adapter.streamInterpretation(messages, effective, signal, (text) => write('delta', { text }), !follow)
          : await adapter.generateInterpretation(messages, effective, signal, !follow);
      }
      const result = packResult(body.action, completion, count, Math.round(performance.now() - started));
      if (disconnected.signal.aborted) return;
      if (res.headersSent) { write('result', result); res.end(); }
      else json(200, result);
    } catch (failure) {
      if (disconnected.signal.aborted || res.writableEnded || res.destroyed) return;
      const error = timeout.aborted ? new ModelError('timeout', '模型请求超时。请重试或切换模型。', 504) :
        failure instanceof ModelError ? failure : new ModelError('proxy_failure', 'AI 请求未完成，请稍后重试。');
      const payload = { code: error.code, message: error.message };
      if (res.headersSent) { write('error', payload); res.end(); }
      else json(error.status, { error: payload });
    } finally {
      res.off('close', abort);
    }
  };
}