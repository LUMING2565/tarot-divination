import { useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { CardImage, cardMap } from './catalog';
import type { Pick } from './types';
import { Icon } from './ui';

const motifs = ['spark', 'moon', 'sun'] as const;
const cardsPerGroup = 3;

export function DrawCompanion({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return (
    <div className="draw-companion">
      <span className="draw-companion-avatar" aria-hidden="true"><span className="draw-companion-face" /><Icon size={15} /></span>
      <div className="draw-companion-copy"><strong>小塔</strong><p role={live ? 'status' : undefined}>{children}</p></div>
    </div>
  );
}

function TableBack({ index }: { index: number }) {
  return (
    <span className="draw-table-back" aria-hidden="true">
      <span className="draw-back-corner top"><Icon size={12} /></span>
      <span className="draw-back-symbol"><Icon name={motifs[index % motifs.length]} size={38} /></span>
      <span className="draw-back-corner bottom"><Icon size={12} /></span>
    </span>
  );
}

export function DrawTable({ count, chosen, picks, ready, shuffling, onPick, openCard }: {
  count: number;
  chosen: number[];
  picks: Pick[];
  ready: boolean;
  shuffling: boolean;
  onPick: (index: number) => void;
  openCard: (pick: Pick) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState(0);
  const groupCount = Math.ceil(count / cardsPerGroup);

  function groupOffset(container: HTMLDivElement, next: number) {
    const first = container.children[0] as HTMLElement | undefined;
    const target = container.children[next * cardsPerGroup] as HTMLElement | undefined;
    return first && target ? target.offsetLeft - first.offsetLeft : 0;
  }

  function detectGroup(container: HTMLDivElement) {
    const stride = groupOffset(container, 1);
    if (stride) setGroup(Math.min(groupCount - 1, Math.round(container.scrollLeft / stride)));
  }

  function nextGroup(offset: number) {
    const container = track.current;
    if (container) {
      const next = Math.max(0, Math.min(groupCount - 1, group + offset));
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      container.scrollTo({ left: groupOffset(container, next), behavior: reduced ? 'instant' : 'smooth' });
      if (reduced) setGroup(next);
    }
  }

  return (
    <section className={'draw-table' + (shuffling ? ' is-shuffling' : '')} aria-label="洗过的牌" aria-busy={shuffling}>
      <div className="draw-card-stage">
        <span className="draw-table-glint glint-a" aria-hidden="true"><Icon size={28} /></span>
        <span className="draw-table-glint glint-b" aria-hidden="true"><Icon size={18} /></span>
        <span className="draw-table-glint glint-c" aria-hidden="true"><Icon size={14} /></span>
        <div className="draw-deck-track" ref={track} onScroll={({ currentTarget }) => detectGroup(currentTarget)}>
          {Array.from({ length: count }, (_, index) => {
            const pick = picks[chosen.indexOf(index)];
            const card = pick && cardMap.get(pick.id);
            return (
              <button type="button" className={'draw-table-card' + (card ? ' is-revealed' : '')} key={index}
                disabled={shuffling || (ready && !card)} aria-label={card ? '查看' + card.name + '牌面' : '揭开第 ' + (index + 1) + ' 张牌'}
                onClick={() => card ? openCard(pick) : onPick(index)}>
                <span className="draw-card-inner">
                  <TableBack index={index} />
                  <span className="draw-table-front">{card && <CardImage card={card} reversed={pick.reversed} eager />}</span>
                </span>
              </button>
            );
          })}
        </div>
        {shuffling && (
          <div className="draw-shuffle-stack" aria-hidden="true">
            {[0, 1, 2].map((index) => <span key={index} className="draw-shuffle-card" style={{ '--shuffle-card': index } as CSSProperties}><TableBack index={index} /></span>)}
          </div>
        )}
      </div>
      <div className="draw-deck-controls">
        <button type="button" className="button secondary" disabled={shuffling || group === 0} onClick={() => nextGroup(-1)}>上一组</button>
        <span className="draw-deck-page" aria-live="polite">{group + 1} / {groupCount} 组</span>
        <button type="button" className="button secondary" disabled={shuffling || group >= groupCount - 1} onClick={() => nextGroup(1)}>下一组</button>
      </div>
    </section>
  );
}