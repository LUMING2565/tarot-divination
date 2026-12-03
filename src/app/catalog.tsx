import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { deck as rawDeck, spreads as rawSpreads, categories as rawCategories } from '../tarot/index.js';
import type { Card, Category, Pick, Spread } from './types';
import { Heading, Icon, Link } from './ui';
import type { Navigate } from './ui';

export const deck = rawDeck as unknown as Card[];
export const spreads = rawSpreads as unknown as Spread[];
export const categories = rawCategories as unknown as Category[];
export const cardMap = new Map(deck.map((card) => [card.id, card]));
export const spreadMap = new Map(spreads.map((spread) => [spread.id, spread]));
export const suitNames: Record<string, string> = { major: '大阿尔卡那', wands: '权杖', cups: '圣杯', swords: '宝剑', pentacles: '星币' };

const domainNames: Record<string, string> = {
  love: '感情', career: '事业', study: '学业', relationships: '人际关系', relationship: '人际关系',
  social: '人际关系', growth: '自我成长', choice: '生活选择', daily: '每日指引',
};

export function CardImage({ card, reversed, eager }: { card: Card; reversed?: boolean; eager?: boolean }) {
  return <img className={'card-image' + (reversed ? ' reversed' : '')} src={'/' + card.image.replace(/^\//, '')} alt={card.name} loading={eager ? 'eager' : 'lazy'} />;
}

export function SpreadMini({ spread }: { spread: Spread }) {
  const xs = spread.positions.map((position) => position.x);
  const ys = spread.positions.map((position) => position.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);

  return (
    <span className="spread-mini" aria-hidden="true">
      {spread.positions.map((position, index) => (
        <i key={index} style={{ gridColumn: position.x - left + 1, gridRow: position.y - top + 1, zIndex: index }} />
      ))}
    </span>
  );
}

export function SpreadTile({ spread, selected, onSelect }: { spread: Spread; selected?: boolean; onSelect: () => void }) {
  return (
    <button type="button" className="spread-option" onClick={onSelect} aria-pressed={selected}>
      <SpreadMini spread={spread} />
      <span className="spread-count">{spread.positions.length} 张牌</span>
      <strong>{spread.name}</strong>
      <p>{spread.description}</p>
    </button>
  );
}

export function CardsLayout({ spread, picks, openCard, arranged = false }: {
  spread: Spread;
  picks: Pick[];
  openCard: (pick: Pick) => void;
  arranged?: boolean;
}) {
  const xs = spread.positions.map((position) => position.x);
  const ys = spread.positions.map((position) => position.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const hasOverlap = new Set(spread.positions.map(({ x, y }) => x + ':' + y)).size !== spread.positions.length;
  const useLayout = arranged && !hasOverlap;
  const dims = { '--spread-columns': Math.max(...xs) - left + 1, '--spread-rows': Math.max(...ys) - top + 1 } as CSSProperties;

  return (
    <div className={'cards-line' + (useLayout ? ' arranged' : '')} style={dims}>
      {spread.positions.map((position, index) => {
        const pick = picks[index];
        const card = pick && cardMap.get(pick.id);
        const grid = useLayout ? { gridColumn: position.x - left + 1, gridRow: position.y - top + 1 } : undefined;
        return (
          <div className="draw-slot" key={index} style={grid}>
            {card
              ? <button className="card-face" type="button" onClick={() => openCard(pick)} aria-label={position.name + '：' + card.name + (pick.reversed ? '逆位' : '正位')}><CardImage card={card} reversed={pick.reversed} eager /></button>
              : <span className="empty-slot" aria-hidden="true"><Icon size={16} /></span>}
            <strong>{position.name}</strong>
            {card && <small>{card.name} · {pick.reversed ? '逆位' : '正位'}</small>}
          </div>
        );
      })}
    </div>
  );
}

export function CardDialog({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reversed, setReversed] = useState(pick.reversed);
  const card = cardMap.get(pick.id);

  useEffect(() => {
    if (card && !ref.current?.open) ref.current?.showModal();
  }, [card]);

  if (!card) return null;
  const side = reversed ? card.reversed : card.upright;
  const symbols = Array.isArray(card.symbols) ? card.symbols.join('、') : card.symbols;

  return (
    <dialog ref={ref} aria-labelledby="card-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <button className="icon-button dialog-close" type="button" aria-label="关闭牌面详情" onClick={() => ref.current?.close()}><Icon name="close" /></button>
      <div className="card-details">
        <CardImage card={card} reversed={reversed} eager />
        <div className="stack">
          <div><h2 id="card-title" className="group-title">{card.name}</h2><p className="meta">{card.en} · {suitNames[card.suit] ?? card.suit}</p></div>
          <div className="chip-row">
            <button type="button" className="chip" aria-pressed={!reversed} onClick={() => setReversed(false)}>正位</button>
            <button type="button" className="chip" aria-pressed={reversed} onClick={() => setReversed(true)}>逆位</button>
          </div>
          <p className="state-label lavender">{side.keywords.join(' · ')}</p>
          <p>{side.meaning}</p>
          <dl className="attributes">
            <div><dt>牌面场景</dt><dd>{card.scene}</dd></div>
            <div><dt>象征元素</dt><dd>{[card.element, symbols].filter(Boolean).join(' · ')}</dd></div>
            <div><dt>数字或宫廷象征</dt><dd>{card.numerology}</dd></div>
            {Object.entries(card.domains).map(([key, value]) => <div key={key}><dt>{domainNames[key] ?? key}</dt><dd>{value}</dd></div>)}
            <div><dt>行动建议</dt><dd>{card.action}</dd></div>
          </dl>
        </div>
      </div>
    </dialog>
  );
}

export function Home({ navigate, openCard, onSample }: { navigate: Navigate; openCard: (pick: Pick) => void; onSample: () => void }) {
  const day = new Date();
  const stamp = day.getFullYear() * 372 + day.getMonth() * 31 + day.getDate();
  const daily = deck[((stamp * 2654435761) >>> 0) % deck.length];

  return (
    <div className="shell">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Icon /> 塔罗自我探索</div>
          <h1><span>在牌与牌之间，</span><span>探索内心的答案。</span></h1>
          <p>让塔罗的象征与 AI 的深度分析，陪你重新理解当下。</p>
          <div className="hero-actions">
            <Link href="/read" onNavigate={navigate} className="button primary"><Icon size={18} />开始探索</Link>
            <Link href="/library" onNavigate={navigate} className="button secondary">浏览塔罗牌库</Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="orbit" /><span className="orbit inner" />
          <span className="hero-glint one"><Icon size={25} /></span>
          <span className="hero-glint two"><Icon size={20} /></span>
          <figure className="hero-card art-face"><img src="/cards/rws/17-the-star.jpg" alt="" /></figure>
          <figure className="hero-card card-back art-back"><span className="back-emblem"><Icon size={44} /></span></figure>
        </div>
      </section>
      <section className="home-section home-grid">
        <div>
          <div className="section-head"><h2 className="group-title">常用牌阵</h2><Link href="/read" onNavigate={navigate} className="button plain">查看全部</Link></div>
          <div className="spread-grid">
            {spreads.slice(0, 3).map((spread) => <SpreadTile key={spread.id} spread={spread} onSelect={() => navigate('/read?spread=' + spread.id)} />)}
          </div>
        </div>
        {daily && <div>
          <div className="section-head"><h2 className="group-title">每日一张牌</h2></div>
          <div className="panel daily">
            <figure className="daily-art"><CardImage card={daily} eager /></figure>
            <div className="daily-copy">
              <h3>{daily.name}</h3>
              <p className="muted">{daily.upright.keywords.slice(0, 3).join(' · ')}</p>
              <button className="button plain" onClick={() => openCard({ id: daily.id, reversed: false })}>查看今日牌义</button>
            </div>
          </div>
        </div>}
      </section>
      <section className="home-section panel about">
        <div><h2 className="group-title">从一个问题开始</h2><p className="muted">78 张韦特塔罗、6 种牌阵。把牌义、牌位和牌间关系放在一起，为当下的处境添一个观察角度。</p></div>
        <button type="button" className="button secondary" onClick={onSample}>查看预设 AI 解读示例</button>
      </section>
    </div>
  );
}

export function Library({ favorites, toggle, openCard }: { favorites: string[]; toggle: (id: string) => void; openCard: (pick: Pick) => void }) {
  const [query, setQuery] = useState('');
  const [suit, setSuit] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const needle = query.trim().toLowerCase();
  const filtered = deck.filter((card) => {
    const matchesSuit = suit === 'all' || suit === card.suit || (suit === 'minor' && card.arcana === 'minor');
    return matchesSuit && (!onlyFavorites || favorites.includes(card.id)) && (card.name + ' ' + card.en).toLowerCase().includes(needle);
  });

  return (
    <div className="page shell">
      <Heading title="塔罗牌库" description="浏览 78 张韦特塔罗的牌面、正逆位和象征。" />
      <div className="tabs-toolbar">
        <input type="search" aria-label="按中文或英文牌名搜索" placeholder="搜索中文或英文牌名" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="筛选花色" value={suit} onChange={(event) => setSuit(event.target.value)}>
          <option value="all">全部牌</option>
          <option value="minor">小阿尔卡那</option>
          {Object.entries(suitNames).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
        <button className="chip" aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(!onlyFavorites)}>只看收藏</button>
      </div>
      <p className="meta" style={{ marginBottom: 12 }} aria-live="polite">{filtered.length} 张牌</p>
      <div className="library-grid">
        {filtered.map((card) => (
          <article className="library-item" key={card.id}>
            <button className="icon-button" aria-label={'收藏' + card.name} aria-pressed={favorites.includes(card.id)} onClick={() => toggle(card.id)}><Icon name="star" size={17} /></button>
            <button className="library-open" onClick={() => openCard({ id: card.id, reversed: false })}>
              <figure className="library-picture"><CardImage card={card} /></figure>
              <div className="library-name"><h2>{card.name}</h2><span>{card.en}</span><span>{card.upright.keywords.slice(0, 2).join(' · ')}</span></div>
            </button>
          </article>
        ))}
      </div>
      {!filtered.length && <div className="panel empty"><h2 className="group-title">没有符合条件的牌</h2><button className="button secondary" onClick={() => { setQuery(''); setSuit('all'); setOnlyFavorites(false); }}>清除筛选</button></div>}
    </div>
  );
}