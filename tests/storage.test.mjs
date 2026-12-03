import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deck, localInterpretation } from '../src/tarot/index.js';
import { exportHistory, getHistory, getFavorites, importHistory, putHistory, removeHistory, setFavorites } from '../src/storage/browser.js';
import { DEFAULT_SETTINGS, loadSettings, resetSettings, saveSettings } from '../src/ai/client.mjs';

function memory() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}
const reading = { question: '我如何改进协作？', category: 'relationships', spreadId: 'single', cards: [{ id: deck[8].id, reversed: true }] };
const entry = {
  id: 'entry-1',
  createdAt: '2026-11-14T07:00:00.000Z',
  reading,
  result: { source: 'ai', interpretation: localInterpretation(reading), model: 'fixture', elapsedMs: 205, usage: { input: 250, output: 130, total: 380 } },
  messages: [{ role: 'user', content: '行动建议是什么？' }, { role: 'assistant', content: '从一次明确的协商开始。' }],
};

test('round-trips saved card, orientation, model metadata, and chat; import deduplicates', () => {
  const storage = memory();
  assert.deepEqual(getHistory(storage), []);
  putHistory(entry, storage);
  const [saved] = getHistory(storage);
  assert.deepEqual(saved.reading, entry.reading);
  assert.deepEqual(saved.messages, entry.messages);
  assert.deepEqual(saved.result, entry.result);
  const exported = exportHistory([{ ...entry, settings: { apiKey: 'should-not-be-saved' } }]);
  assert.doesNotMatch(exported, /should-not-be-saved|apiKey/);
  assert.equal(importHistory(exported, storage).added, 0);
  assert.deepEqual(removeHistory(entry.id, storage), []);
  assert.equal(importHistory(exported, storage).added, 1);
  assert.equal(getHistory(storage)[0].id, 'entry-1');
});

test('legacy records can be inspected and removed without modifying the original storage key', () => {
  const storage = memory();
  const original = JSON.stringify([{ id: 'old', timestamp: 1701000000000, question: '旧提问', spread_type: 'single', cards: [{ name: deck[0].name, is_reversed: true }], ai_overall: '旧版原文' }]);
  storage.setItem('tarot_history', original);
  const [saved] = getHistory(storage);
  assert.equal(saved.legacyText, '旧版原文');
  assert.equal(saved.result.source, 'legacy');
  assert.deepEqual(saved.reading.cards, [{ id: deck[0].id, reversed: true }]);
  assert.deepEqual(removeHistory('old', storage), []);
  assert.deepEqual(getHistory(storage), []);
  assert.equal(storage.getItem('tarot_history'), original);
});

test('invalid imports cannot replace stored readings and favorites reject unknown cards', () => {
  const storage = memory();
  putHistory(entry, storage);
  assert.throws(() => importHistory('{"records":[null]}', storage), /无法识别/);
  assert.throws(() => importHistory('{invalid', storage), /JSON/);
  assert.equal(getHistory(storage).length, 1);
  setFavorites([deck[0].id, deck[0].id, 'missing'], storage);
  assert.deepEqual(getFavorites(storage), [deck[0].id]);
});

test('model preferences persist without a key and reset preserves default demo mode', () => {
  const storage = memory();
  storage.setItem('deepseek_api_key', 'legacy-key');
  saveSettings({ provider: 'deepseek', apiKey: 'test-only-key', model: 'custom-name', temperature: 0.3, maxTokens: 4321, stream: false }, storage);
  const saved = storage.getItem('tarot-ai:model-settings');
  assert.doesNotMatch(saved, /test-only-key|apiKey/);
  assert.equal(storage.getItem('deepseek_api_key'), null);
  const restored = loadSettings(storage);
  assert.equal(restored.apiKey, 'test-only-key');
  assert.equal(restored.maxTokens, 4321);
  assert.equal(restored.model, 'custom-name');
  assert.equal(restored.stream, false);
  resetSettings(storage);
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
});