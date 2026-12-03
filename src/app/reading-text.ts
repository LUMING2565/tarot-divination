import { cardMap, spreadMap } from './catalog';
import type { Entry } from './types';

export const overviewLabels = { theme: '核心主题', tension: '主要矛盾', focus: '当前关注', trend: '象征趋势' } as const;
export const actionLabels = { now: '现在可以做', watch: '近期留意', avoid: '建议避免', reflection: '思考问题' } as const;
export const cardLabels = { symbolism: '牌面象征', meaning: '正逆位含义', position: '牌位含义', connection: '与问题的联系', reminder: '提醒' } as const;

export function cardCaption(entry: Entry, index: number) {
  const pick = entry.reading.cards[index];
  const position = spreadMap.get(entry.reading.spreadId)?.positions[index]?.name ?? ('牌位 ' + (index + 1));
  if (!pick) return position;
  return position + ' · ' + (cardMap.get(pick.id)?.name ?? pick.id) + ' · ' + (pick.reversed ? '逆位' : '正位');
}

export function sourceLabel(entry: Entry) {
  if (entry.result.source === 'ai') return 'AI 解读';
  if (entry.result.source === 'sample') return '预设 AI 示例';
  if (entry.result.source === 'legacy') return '旧版解读';
  return '本地规则解读';
}

export function readingMarkdown(entry: Entry, forSharing = false) {
  const { reading, result } = entry;
  const title = spreadMap.get(reading.spreadId)?.name ?? reading.spreadId;
  const layout = reading.cards.map((_, index) => '- ' + cardCaption(entry, index));
  const publicPart = ['# Tarot AI · ' + title, '', '## 牌阵', ...layout];
  if (forSharing) return publicPart.join('\n');
  const analysis = result.interpretation;
  const lines = [
    ...publicPart, '', '## 本次记录',
    '问题：' + (reading.question || '开放式解读'),
    '来源：' + sourceLabel(entry) + (result.model ? ' · ' + result.model : ''),
  ];
  if (analysis) {
    lines.push('', '## 整体解读', ...entries(overviewLabels, analysis.overview));
    lines.push('', '## 单牌逐张解读');
    analysis.cards.forEach((card, index) => lines.push('', '### ' + cardCaption(entry, index), ...entries(cardLabels, card)));
    lines.push('', '## 牌间关系', ...analysis.relationships.map((item) => '- **' + item.title + '**：' + item.analysis));
    lines.push('', '## 专项分析', ...analysis.specialized.map((item) => '- **' + item.title + '**：' + item.analysis));
    lines.push('', '## 行动建议', ...entries(actionLabels, analysis.actions), '', '## 总结', analysis.summary);
  }
  if (entry.legacyText) lines.push('', '## 原始解读', entry.legacyText);
  if (entry.messages.length) lines.push('', '## 追问', ...entry.messages.map((item) => (item.role === 'user' ? '**你**：' : '**AI**：') + item.content));
  return lines.join('\n');
}

function entries<T extends string>(labels: Record<T, string>, values: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((key) => '- **' + labels[key] + '**：' + values[key]);
}

export function downloadText(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作未完成，请再试一次。';
}