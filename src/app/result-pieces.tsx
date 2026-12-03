import type { ReactNode } from 'react';
import { Icon } from './ui';
import type { IconName } from './ui';

type Tone = 'peach' | 'rose' | 'lemon' | 'mint' | 'lilac' | 'sky';
type Piece = { icon: IconName; tone: Tone };

export const pieces = {
  spread: { icon: 'cards', tone: 'lilac' },
  overview: { icon: 'sun', tone: 'lemon' },
  individual: { icon: 'moon', tone: 'rose' },
  links: { icon: 'chain', tone: 'sky' },
  specialty: { icon: 'compass', tone: 'lilac' },
  actions: { icon: 'sprout', tone: 'mint' },
  summary: { icon: 'heart', tone: 'peach' },
  chat: { icon: 'chat', tone: 'rose' },
  archive: { icon: 'bookmark', tone: 'lemon' },
} satisfies Record<string, Piece>;

export function Block({ piece, small = false }: { piece: Piece; small?: boolean }) {
  return <span className={`result-block tone-${piece.tone}${small ? ' small' : ''}`} aria-hidden="true"><Icon name={piece.icon} size={small ? 16 : 22} /></span>;
}

export function PanelTitle({ id, piece, children }: { id?: string; piece: Piece; children: ReactNode }) {
  return <h2 className="result-panel-title" id={id}><Block piece={piece} />{children}</h2>;
}

export function Fold({ id, title, piece, children, defaultOpen }: { id: string; title: string; piece: Piece; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details id={id} className={`panel reading-section tone-${piece.tone}`} open={defaultOpen}>
      <summary><h2><Block piece={piece} />{title}<span className="result-chevron"><Icon name="chevron" size={17} /></span></h2></summary>
      <div className="section-body">{children}</div>
    </details>
  );
}

export function Highlights<T extends string>({ labels, data, icons }: {
  labels: Record<T, string>;
  data: Record<T, string>;
  icons: Record<T, Piece>;
}) {
  return (
    <div className="insight-grid">
      {(Object.keys(labels) as T[]).map((key) => (
        <article className={`result-note tone-${icons[key].tone}`} key={key}>
          <h3><Block piece={icons[key]} small />{labels[key]}</h3>
          <p>{data[key]}</p>
        </article>
      ))}
    </div>
  );
}

const linkTones: Tone[] = ['sky', 'lilac', 'mint'];
const specialtyTones: Tone[] = ['lilac', 'peach', 'rose'];

export function Notes({ items, type }: { items: { title: string; analysis: string }[]; type: 'links' | 'specialty' }) {
  const tones = type === 'links' ? linkTones : specialtyTones;
  return (
    <div className={`result-notes result-notes-${type}`}>
      {items.map((item, index) => {
        const piece = { ...pieces[type], tone: tones[index % tones.length] };
        return (
          <article className={`result-note tone-${piece.tone}`} key={index}>
            <h3><Block piece={piece} small />{item.title}</h3>
            <p>{item.analysis}</p>
          </article>
        );
      })}
    </div>
  );
}

export function ResultIndex({ hasReading, hasLegacy }: { hasReading: boolean; hasLegacy: boolean }) {
  const items = [
    ...(hasLegacy ? [{ id: 'reading-legacy', title: '原始解读', piece: pieces.archive }] : []),
    ...(hasReading ? [
      { id: 'reading-overview', title: '整体解读', piece: pieces.overview },
      { id: 'reading-cards', title: '单牌解读', piece: pieces.individual },
      { id: 'reading-links', title: '牌间联系', piece: pieces.links },
      { id: 'reading-specialty', title: '专项分析', piece: pieces.specialty },
      { id: 'reading-actions', title: '行动建议', piece: pieces.actions },
    ] : []),
    { id: 'reading-chat', title: '继续追问', piece: pieces.chat },
  ];

  return (
    <nav className="result-index" aria-label="解读内容导航">
      {items.map(({ id, title, piece }) => (
        <a key={id} className={`result-index-tile tone-${piece.tone}`} href={`#${id}`} onClick={() => {
          const section = document.getElementById(id);
          if (section instanceof HTMLDetailsElement) section.open = true;
        }}>
          <Block piece={piece} />{title}
        </a>
      ))}
    </nav>
  );
}

export const overviewPieces = {
  theme: { icon: 'spark', tone: 'lemon' },
  tension: { icon: 'puzzle', tone: 'rose' },
  focus: { icon: 'focus', tone: 'lilac' },
  trend: { icon: 'wave', tone: 'sky' },
} satisfies Record<string, Piece>;

export const actionPieces = {
  now: { icon: 'sprout', tone: 'mint' },
  watch: { icon: 'star', tone: 'lemon' },
  avoid: { icon: 'flag', tone: 'peach' },
  reflection: { icon: 'help', tone: 'lilac' },
} satisfies Record<string, Piece>;

export const cardPieces = {
  symbolism: { icon: 'spark', tone: 'lemon' },
  meaning: { icon: 'moon', tone: 'lilac' },
  position: { icon: 'focus', tone: 'sky' },
  connection: { icon: 'chain', tone: 'rose' },
  reminder: { icon: 'heart', tone: 'mint' },
} satisfies Record<string, Piece>;
