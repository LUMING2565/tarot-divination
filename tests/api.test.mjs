import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createAIMiddleware } from '../server/ai.js';
import { buildTarget, ChatCompletionsAdapter } from '../server/adapter.mjs';
import { events } from '../src/ai/protocol.mjs';
import { deck, localInterpretation } from '../src/tarot/index.js';

const reading = { question: '如何恢复可持续的工作节奏？', category: 'career', spreadId: 'single', cards: [{ id: deck[17].id, reversed: false }] };
const interpretation = localInterpretation(reading);
const settings = { provider: 'deepseek', model: 'mock-tarot-model', apiKey: 'fixture-key', stream: false };
const usage = { prompt_tokens: 200, completion_tokens: 70, total_tokens: 270 };

function completion(content) {
  return Response.json({ model: 'fake-model-v1', choices: [{ message: { content }, finish_reason: 'stop' }], usage });
}

function providerStream(data, complete = true) {
  const dataEvent = (delta, extra = {}) => 'data: ' + JSON.stringify({ model: 'fake-model-v1', choices: [{ delta, ...extra }] }) + '\r\n\r\n';
  const payload = dataEvent({ content: data.slice(0, 50) }) + dataEvent({ content: data.slice(50) }) +
    (complete ? dataEvent({}, { finish_reason: 'stop' }) + 'data: ' + JSON.stringify({ choices: [], usage }) + '\r\n\r\ndata: [DONE]\r\n\r\n' : '');
  const bytes = new TextEncoder().encode(payload);
  const body = new ReadableStream({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += 17) controller.enqueue(bytes.slice(offset, offset + 17));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

async function fixture(t, fetchImpl, env = {}, options = {}) {
  const server = createServer(createAIMiddleware(env, { fetchImpl, ...options }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/ai';
  t.after(() => { server.closeAllConnections(); server.close(); });
  return (payload, headers = {}) => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(payload),
  });
}

test('the proxy sends fixed card, position, category and knowledge and produces structured output', async (t) => {
  const request = await fixture(t, async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer fixture-key');
    assert.equal(options.redirect, 'error');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, settings.model);
    const context = JSON.parse(payload.messages[1].content);
    assert.equal(context.question, reading.question);
    assert.equal(context.cards[0].id, reading.cards[0].id);
    assert.equal(context.cards[0].orientation, '正位');
    assert.equal(context.cards[0].position.name, '今日指引');
    assert.equal(context.category.id, 'career');
    return completion(JSON.stringify(interpretation));
  });
  const response = await request({ action: 'interpret', reading, settings });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.source, 'ai');
  assert.deepEqual(result.interpretation, interpretation);
  assert.equal(result.model, 'fake-model-v1');
  assert.equal(result.usage.total, 270);
  assert.ok(result.elapsedMs >= 0);
  assert.doesNotMatch(JSON.stringify(result), /fixture-key/);
});

test('streamed results carry deltas followed by one validated result and usage', async (t) => {
  const text = JSON.stringify(interpretation);
  const request = await fixture(t, async () => providerStream(text));
  const response = await request({ action: 'interpret', reading, settings: { ...settings, stream: true } });
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const received = [];
  for await (const message of events(response.body)) received.push({ ...message, data: JSON.parse(message.data) });
  assert.equal(received.filter(({ event }) => event === 'delta').map(({ data }) => data.text).join(''), text);
  assert.equal(received.at(-1).event, 'result');
  assert.equal(received.at(-1).data.usage.total, 270);
  assert.equal(received.at(-1).data.streaming, true);
});

test('follow-up preserves the original draw and reading plus all selected prior turns', async (t) => {
  const history = [
    { role: 'user', content: '星星在这个牌位是什么意思？' },
    { role: 'assistant', content: '它邀请你恢复一个轻量习惯。' },
    { role: 'user', content: '怎样观察这个习惯有没有帮助？' },
  ];
  const request = await fixture(t, async (_, options) => {
    const { messages } = JSON.parse(options.body);
    const context = JSON.parse(messages[1].content);
    assert.equal(context.cards[0].id, reading.cards[0].id);
    assert.equal(context.originalInterpretation, interpretation.summary);
    assert.deepEqual(messages.slice(2), history);
    return providerStream('记录一周实际的精力变化。');
  });
  const response = await request({ action: 'followup', reading, messages: history, initialSummary: interpretation.summary, settings: { ...settings, stream: true } });
  const collected = [];
  for await (const message of events(response.body)) collected.push(message);
  assert.equal(JSON.parse(collected.at(-1).data).message, '记录一周实际的精力变化。');
});

test('invalid interpretation, invalid cards, and incomplete streams report explicit failures', async (t) => {
  const request = await fixture(t, async (_, options) => JSON.parse(options.body).stream ? providerStream('halfway', false) : completion('unstructured'));
  const invalid = await request({ action: 'interpret', reading, settings });
  assert.equal(invalid.status, 502);
  assert.equal((await invalid.json()).error.code, 'invalid_interpretation');
  const forged = await request({ action: 'interpret', reading: { ...reading, cards: [] }, settings });
  assert.equal(forged.status, 400);
  const partial = await request({ action: 'interpret', reading, settings: { ...settings, stream: true } });
  const received = [];
  for await (const message of events(partial.body)) received.push(message);
  assert.equal(received.at(-1).event, 'error');
  assert.equal(JSON.parse(received.at(-1).data).code, 'incomplete_stream');
});

test('unsupported streaming degrades to a truthful non-stream result; transient calls retry', async (t) => {
  let count = 0;
  const request = await fixture(t, async (_, options) => {
    count++;
    if (count === 1) return new Response('Service unavailable', { status: 503 });
    if (count === 2) return Response.json({ error: 'streaming unsupported' }, { status: 422 });
    assert.equal(JSON.parse(options.body).stream, false);
    return completion(JSON.stringify(interpretation));
  });
  const response = await request({ action: 'interpret', reading, settings: { ...settings, stream: true } });
  assert.equal(count, 3);
  assert.equal((await response.json()).streaming, false);
});

test('credentials stay on approved endpoints and environments and missing keys fail', async (t) => {
  const request = await fixture(t, async () => { assert.fail('must not call the provider'); });
  const missingKey = await request({ action: 'test', settings: { ...settings, apiKey: '' } });
  assert.equal(missingKey.status, 401);
  const customDenied = await request({ action: 'test', settings: { ...settings, baseURL: 'https://another.invalid/v1' } });
  assert.equal(customDenied.status, 403);
  const crossOrigin = await request({ action: 'test', settings }, { Origin: 'https://another.invalid' });
  assert.equal(crossOrigin.status, 403);
  const demoEnv = { DEEPSEEK_API_KEY: 'server-test-key' };
  const serverSettings = { ...settings, baseURL: 'https://api.deepseek.com', apiKey: '' };
  assert.throws(() => buildTarget(serverSettings, demoEnv), /自带 API Key/);
  assert.equal(buildTarget(serverSettings, { ...demoEnv, TAROT_ENABLE_SERVER_KEYS: 'true' }).usesServerKey, true);
  const ollama = { provider: 'ollama', model: 'qwen2.5:7b', baseURL: 'http://127.0.0.1:11434/v1' };
  assert.throws(() => buildTarget(ollama, { VERCEL: '1', TAROT_ENABLE_LOCAL_OLLAMA: 'true' }), /本地代理/);
  assert.equal(buildTarget(ollama, { TAROT_ENABLE_LOCAL_OLLAMA: 'true' }).endpoint, 'http://127.0.0.1:11434/v1/chat/completions');
});

test('adapter forwards cancellations without retrying', async () => {
  const abort = new AbortController();
  let attempts = 0;
  const adapter = new ChatCompletionsAdapter({ provider: 'deepseek', key: 'fixture', endpoint: 'https://api.deepseek.com/chat/completions' }, async (_, options) => {
    attempts++;
    assert.equal(options.signal, abort.signal);
    abort.abort(new Error('aborted'));
    throw options.signal.reason;
  });
  await assert.rejects(adapter.testConnection(settings, abort.signal), /aborted/);
  assert.equal(attempts, 1);
});