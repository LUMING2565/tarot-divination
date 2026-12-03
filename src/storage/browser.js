import { deck, spreads } from '../tarot/index.js';

const historyKey = 'tarot-ai:history:v2';
const favoriteKey = 'tarot-ai:favorites';
const legacyKeys = ['tarot_history', 'tarotHistory', 'tarot_readings', 'tarotReadingHistory', 'tarot-history'];
const knownCards = new Map(deck.flatMap((card) => [card.id, card.name, card.en, String(Number(card.image.split('/').at(-1).split('-')[0]))].map((name) => [String(name).toLowerCase(), card.id])));
const cardIds = new Set(deck.map((card) => card.id));
const knownSpreads = new Map(spreads.flatMap((spread) => [spread.id, spread.name].map((name) => [name, spread.id])));
const spreadAliases = { single: '单张牌', three: '过去、现在、未来', relationship: '关系分析', horseshoe: '马蹄牌阵', celtic: '凯尔特十字' };
const sources = new Set(['ai', 'local', 'sample', 'legacy']);

function field(value, limit = 12000) {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function read(storage, key) {
  return storage.getItem(key);
}

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function writable(storage) {
  if (!storage) throw new Error('浏览器存储不可用。');
  return storage;
}

function saveJSON(storage, key, value) {
  try { writable(storage).setItem(key, JSON.stringify(value)); }
  catch { throw new Error('无法写入浏览器存储，请检查存储权限或先导出较早的记录。'); }
}

function dictionary(input, keys) {
  if (!input || typeof input !== 'object' || keys.some((key) => typeof input[key] !== 'string')) return null;
  return Object.fromEntries(keys.map((key) => [key, field(input[key])]));
}

function analysis(input) {
  if (!input || typeof input !== 'object' || typeof input.summary !== 'string') return null;
  const overview = dictionary(input.overview, ['theme', 'tension', 'focus', 'trend']);
  const actions = dictionary(input.actions, ['now', 'watch', 'avoid', 'reflection']);
  if (!overview || !actions || !Array.isArray(input.cards) || !Array.isArray(input.relationships) || !Array.isArray(input.specialized)) return null;
  const cards = input.cards.slice(0, 10).map((item) => dictionary(item, ['symbolism', 'meaning', 'position', 'connection', 'reminder']));
  const list = (items) => items.slice(0, 32).map((item) => dictionary(item, ['title', 'analysis'])).filter(Boolean);
  if (cards.some((item) => !item)) return null;
  return { overview, cards, relationships: list(input.relationships), specialized: list(input.specialized), actions, summary: field(input.summary) };
}

function normalizeCards(cards) {
  if (!Array.isArray(cards)) return [];
  return cards.slice(0, 10).flatMap((item) => {
    const value = item?.id ?? item?.cardId ?? item?.card_id ?? item?.card?.id ?? item?.name ?? item;
    if (typeof value !== 'string' && typeof value !== 'number') return [];
    const text = String(value);
    const id = knownCards.get(text.toLowerCase()) ?? knownCards.get(String(item?.name ?? '').toLowerCase()) ?? text.slice(0, 120);
    return [{ id, reversed: [true, 1, 'true', 'reversed', '逆位'].includes(item?.reversed ?? item?.is_reversed ?? item?.isReversed ?? item?.orientation) }];
  });
}

function normalizeTime(value) {
  const date = new Date(typeof value === 'number' && value > 0 && value < 1e11 ? value * 1000 : value ?? 0);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

function normalizeSpread(value) {
  const id = field(value, 120);
  return knownSpreads.get(id) ?? knownSpreads.get(spreadAliases[id]) ?? id;
}

function fingerprint(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16);
}

function normalize(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const input = entry.reading && typeof entry.reading === 'object' ? entry.reading : entry;
  const reading = {
    question: field(input.question, 2500),
    category: field(input.category ?? input.categoryId ?? input.domain, 100) || 'daily',
    spreadId: normalizeSpread(input.spreadId ?? input.spread_type ?? input.spreadType ?? input.spread?.id ?? input.spread?.name ?? input.spread ?? entry.result?.spread_type),
    cards: normalizeCards(input.cards ?? input.drawnCards ?? entry.result?.cards),
  };
  const createdAt = normalizeTime(entry.createdAt ?? entry.timestamp ?? entry.created_at ?? entry.date);
  const raw = entry.result ?? entry;
  const structured = analysis(raw.interpretation ?? raw.analysis ?? entry.interpretation);
  const legacyText = field(entry.legacyText ?? raw.ai_overall ?? raw.overall_reading ?? raw.overall ?? raw.aiReading ?? raw.summary ?? (typeof entry.result === 'string' ? entry.result : entry.reading), 40000);
  if (!structured && !legacyText && !reading.cards.length && !reading.question && !reading.spreadId) return null;
  const id = (typeof entry.id === 'string' || typeof entry.id === 'number') ? String(entry.id).slice(0, 220) : 'legacy-' + fingerprint(JSON.stringify({ createdAt, reading, legacyText }));
  const rawMessages = entry.messages ?? entry.chat ?? entry.conversation;
  const messages = Array.isArray(rawMessages) ? rawMessages.slice(-200).flatMap((message) => {
    const content = field(message?.content ?? message?.text);
    return ['assistant', 'user'].includes(message?.role) && content ? [{ role: message.role, content }] : [];
  }) : [];
  const result = {
    source: structured && sources.has(raw.source) ? raw.source : structured ? 'local' : 'legacy',
    interpretation: structured,
    model: field(raw.model ?? entry.model, 160) || undefined,
    elapsedMs: finite(raw.elapsedMs),
    usage: raw.usage && {
      input: finite(raw.usage.input ?? raw.usage.prompt_tokens),
      output: finite(raw.usage.output ?? raw.usage.completion_tokens),
      total: finite(raw.usage.total ?? raw.usage.total_tokens),
    },
  };
  return { id, createdAt, reading, result, messages, ...(legacyText && { legacyText }) };
}

function parse(text, strict = false) {
  const payload = JSON.parse(text);
  const records = Array.isArray(payload) ? payload : payload?.records ?? payload?.entries ?? payload?.history ?? payload?.readings;
  if (!Array.isArray(records)) throw new Error('文件中没有可识别的历史记录。');
  const normalized = records.map(normalize);
  if (strict && normalized.some((entry) => !entry)) throw new Error('文件中存在无法识别的记录，请检查 JSON 内容。');
  return normalized.filter(Boolean);
}

function merge(first, second) {
  const records = new Map(first.map((entry) => [entry.id, entry]));
  for (const entry of second) if (!records.has(entry.id)) records.set(entry.id, entry);
  return [...records.values()];
}

function load(storage) {
  const current = read(storage, historyKey);
  if (current !== null) return parse(current);
  return legacyKeys.reduce((records, key) => {
    const extra = read(storage, key);
    if (!extra) return records;
    try { return merge(records, parse(extra)); } catch { return records; }
  }, []);
}

export function getHistory(storage = defaultStorage()) {
  if (!storage) return [];
  try { return load(storage); } catch { return []; }
}

export function putHistory(entry, storage = defaultStorage()) {
  const normalized = normalize(entry);
  if (!normalized) throw new Error('当前解读无法保存。');
  const records = merge([normalized], load(writable(storage)));
  saveJSON(storage, historyKey, records);
  return records;
}

export function removeHistory(id, storage = defaultStorage()) {
  const records = load(writable(storage)).filter((entry) => entry.id !== id);
  saveJSON(storage, historyKey, records);
  return records;
}

export function exportHistory(entries) {
  return JSON.stringify({ version: 2, records: entries.map(normalize).filter(Boolean) }, null, 2);
}

export function importHistory(json, storage = defaultStorage()) {
  let incoming;
  try { incoming = parse(json, true); }
  catch (error) {
    if (error instanceof SyntaxError) throw new Error('无法读取 JSON，请选择有效的历史记录文件。');
    throw error;
  }
  const existing = load(writable(storage));
  const entries = merge(existing, incoming);
  saveJSON(storage, historyKey, entries);
  return { entries, added: entries.length - existing.length };
}

export function getFavorites(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const ids = JSON.parse(read(storage, favoriteKey) ?? '[]');
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => cardIds.has(id)))] : [];
  } catch {
    return [];
  }
}

export function setFavorites(ids, storage = defaultStorage()) {
  saveJSON(storage, favoriteKey, [...new Set(ids.filter((id) => cardIds.has(id)))]);
}