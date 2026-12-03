export interface Card {
  id: string;
  name: string;
  en: string;
  arcana: 'major' | 'minor';
  suit: string;
  rank: string | number;
  element: string;
  image: string;
  upright: { keywords: string[]; meaning: string };
  reversed: { keywords: string[]; meaning: string };
  symbols: string[] | string;
  numerology: string;
  scene: string;
  domains: Record<string, string>;
  action: string;
}

export interface Position {
  name: string;
  meaning: string;
  x: number;
  y: number;
}

export interface Spread {
  id: string;
  name: string;
  description: string;
  positions: Position[];
}

export interface Category {
  id: string;
  name: string;
  examples: string[];
}

export interface Pick {
  id: string;
  reversed: boolean;
}

export interface Reading {
  question: string;
  category: string;
  spreadId: string;
  cards: Pick[];
}

export interface Analysis {
  overview: { theme: string; tension: string; focus: string; trend: string };
  cards: { symbolism: string; meaning: string; position: string; connection: string; reminder: string }[];
  relationships: { title: string; analysis: string }[];
  specialized: { title: string; analysis: string }[];
  actions: { now: string; watch: string; avoid: string; reflection: string };
  summary: string;
}

export interface ModelResult {
  interpretation: Analysis | null;
  source: 'ai' | 'local' | 'sample' | 'legacy';
  model?: string;
  usage?: { input?: number; output?: number; total?: number; prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null;
  elapsedMs?: number;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface Entry {
  id: string;
  createdAt: string;
  reading: Reading;
  result: ModelResult;
  messages: Message[];
  legacyText?: string;
}

export interface Settings {
  provider: string;
  baseURL: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  stream: boolean;
}

export type StreamOptions = { onDelta?: (chunk: string) => void; signal?: AbortSignal; initialSummary?: string };