import { localInterpretation } from '../tarot/index.js';
import { getHistory as loadEntries, putHistory as putEntry, removeHistory as deleteEntry, exportHistory, importHistory as loadImport, getFavorites, setFavorites } from '../storage/browser.js';
import { PROVIDERS, loadSettings, saveSettings, resetSettings, generateInterpretation, followUp, testConnection } from '../ai/client.mjs';
import type { Analysis, Entry, Message, ModelResult, Reading, Settings, StreamOptions } from './types';
import type { ProviderOption } from './settings';

export { getSample } from './sample';
export { exportHistory, getFavorites, setFavorites };

export function getHistory() {
  return loadEntries() as Entry[];
}

export function putHistory(entry: Entry) {
  return putEntry(entry) as Entry[];
}

export function removeHistory(id: string) {
  return deleteEntry(id) as Entry[];
}

export function importHistory(content: string) {
  return loadImport(content) as { entries: Entry[]; added: number };
}

export function getSettings(): Settings {
  return loadSettings() as Settings;
}

export function setSettings(value: Settings): Settings {
  return saveSettings(value);
}

export function clearSettings(): Settings {
  resetSettings();
  return getSettings();
}

export const providers: ProviderOption[] = Object.entries(PROVIDERS).map(([id, config]) => ({
  id,
  name: config.name,
  baseURL: config.baseURL ?? '',
  model: config.model ?? '',
}));

export function localResult(reading: Reading): ModelResult {
  return { interpretation: localInterpretation(reading) as Analysis, source: 'local' };
}

export async function interpret(reading: Reading, settings: Settings, options: StreamOptions): Promise<ModelResult> {
  const result = await generateInterpretation(reading, settings, options);
  return { ...result, source: 'ai' } as ModelResult;
}

export async function follow(reading: Reading, messages: Message[], settings: Settings, options: StreamOptions): Promise<string> {
  const result = await followUp(reading, messages, settings, options);
  return result.message;
}

export async function check(settings: Settings, signal: AbortSignal) {
  return testConnection(settings, { signal });
}