import { useEffect, useRef, useState } from 'react';
import { pickCard, shuffleDeck } from '../tarot/index.js';
import { cardMap, CardsLayout, categories, spreadMap, spreads, SpreadTile } from './catalog';
import { DrawCompanion, DrawTable } from './draw-table';
import type { Pick, Reading } from './types';
import { Heading, Icon } from './ui';
import './draw.css';

const steps = [
  { label: '想一想你的问题', icon: 'chat' },
  { label: '选择牌阵', icon: 'cards' },
  { label: '抽牌并确认', icon: 'spark' },
] as const;
const shuffleDuration = 1050;

export function Draw({ initialSpread, openCard, confirmReading }: {
  initialSpread: string | null;
  openCard: (pick: Pick) => void;
  confirmReading: (reading: Reading) => void;
}) {
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState(categories.find((item) => item.id === 'daily')?.id ?? categories[0].id);
  const [spread, setSpread] = useState(spreadMap.get(initialSpread ?? '') ?? spreads[0]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [shuffled, setShuffled] = useState<ReturnType<typeof shuffleDeck>>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [shuffleCount, setShuffleCount] = useState(0);
  const [shuffling, setShuffling] = useState(false);
  const shuffleTimer = useRef<number | undefined>(undefined);
  const flow = useRef<HTMLElement>(null);
  const previousStep = useRef(step);
  const categoryInfo = categories.find((item) => item.id === category);
  const remaining = spread.positions.length - picks.length;
  const ready = remaining === 0;
  const lastPick = picks.at(-1);
  const lastCard = lastPick && cardMap.get(lastPick.id);
  const nextPositionName = spread.positions[picks.length]?.name ?? '下一个牌位';

  useEffect(() => () => window.clearTimeout(shuffleTimer.current), []);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    flow.current?.focus();
  }, [step]);

  function shuffle() {
    window.clearTimeout(shuffleTimer.current);
    setShuffled(shuffleDeck());
    setChosen([]);
    setPicks([]);
    setShuffleCount((count) => count + 1);
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setShuffling(motion);
    if (motion) shuffleTimer.current = window.setTimeout(() => setShuffling(false), shuffleDuration);
  }

  function pick(index: number) {
    if (shuffling || ready || chosen.includes(index)) return;
    const card = pickCard(shuffled, index, picks.length) as unknown as Pick;
    setChosen([...chosen, index]);
    setPicks([...picks, { id: card.id, reversed: card.reversed }]);
  }

  function selectSpread() {
    window.clearTimeout(shuffleTimer.current);
    setShuffling(false);
    setStep(2);
  }

  const guide = shuffling ? '我在洗牌。趁这会儿，把你想问的事放在心里。'
    : ready ? '牌都选好了。确认牌位后，我们就一起读这副牌。'
    : lastCard ? '刚才翻开的是「' + lastCard.name + '」。下一张留给「' + nextPositionName + '」。'
    : '牌已洗好。为「' + nextPositionName + '」选一张，或者滑动看看下一组。';

  return (
    <div className="page shell draw-page">
      <Heading title="开始解读" />
      <nav className="flow-nav draw-flow" aria-label="解读步骤" ref={flow} tabIndex={-1}>
        {steps.map(({ label, icon }, index) => <span key={label} aria-current={step === index + 1 ? 'step' : undefined}><Icon name={icon} size={16} />{label}</span>)}
      </nav>
      {step === 1 && (
        <div className="draw-step stack">
          <DrawCompanion>你可以告诉我一件想聊的事，也可以留空，看看抽到的牌会让你想到什么。</DrawCompanion>
          <div className="split-layout">
            <section className="panel stack draw-input-panel" aria-labelledby="question-heading">
              <h2 className="group-title" id="question-heading">你想探索什么？</h2>
              <div className="chip-row" aria-label="问题类型">
                {categories.map((item) => <button className="chip" type="button" key={item.id} aria-pressed={item.id === category} onClick={() => setCategory(item.id)}>{item.name}</button>)}
              </div>
              <label className="field">你的问题 <span className="screen-reader">（选填）</span>
                <textarea placeholder="此刻有什么事让你反复想起？" maxLength={500} value={question} onChange={(event) => setQuestion(event.target.value)} />
                <small>选填 · {question.length}/500</small>
              </label>
              <div className="action-row"><button className="button primary" type="button" onClick={() => setStep(2)}>选择牌阵</button></div>
            </section>
            <aside className="panel tint stack draw-example-panel">
              <h2 className="group-title">提问示例</h2>
              {categoryInfo?.examples.map((example) => <button type="button" key={example} onClick={() => setQuestion(example)} className="button secondary">{example}</button>)}
            </aside>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="draw-step stack">
          <DrawCompanion>想看一个当下的提示，可以选单张牌。想多看几个角度，就挑一副多张牌的牌阵。</DrawCompanion>
          <div className="split-layout">
            <section className="stack" aria-label="可选牌阵">
              <div className="spread-grid">{spreads.map((item) => <SpreadTile key={item.id} spread={item} selected={item.id === spread.id} onSelect={() => setSpread(item)} />)}</div>
              <div className="action-row">
                <button className="button secondary" type="button" onClick={() => setStep(1)}>上一步</button>
                <button className="button primary" type="button" onClick={() => { shuffle(); setStep(3); }}><Icon name="shuffle" size={18} />洗牌并开始</button>
              </div>
            </section>
            <aside className="panel stack draw-input-panel">
              <div><h2 className="group-title">{spread.name}</h2><p className="muted">{spread.description}</p></div>
              <ol className="position-list">
                {spread.positions.map((position, index) => <li key={index}><strong>{position.name}</strong><div className="meta">{position.meaning}</div></li>)}
              </ol>
            </aside>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="draw-step stack">
          <DrawCompanion live>{guide}</DrawCompanion>
          <DrawTable key={shuffleCount} count={Math.min(shuffled.length, 18)} chosen={chosen} picks={picks} ready={ready} shuffling={shuffling} onPick={pick} openCard={openCard} />
          <section className="panel draw-positions stack" aria-labelledby="draw-positions-title">
            <div className="draw-positions-head">
              <h2 className="group-title" id="draw-positions-title">{spread.name}</h2>
              <span className="state-label lavender">已选 {picks.length} / {spread.positions.length}</span>
            </div>
            <CardsLayout spread={spread} picks={picks} openCard={openCard} />
            <div className="action-row draw-confirm-actions">
              <button className="button secondary" type="button" onClick={selectSpread}>调整牌阵</button>
              <button className="button secondary" type="button" disabled={shuffling} onClick={shuffle}><Icon name="shuffle" size={17} />重新洗牌</button>
              <button className="button primary" type="button" disabled={!ready || shuffling} onClick={() => confirmReading({ question: question.trim(), category, spreadId: spread.id, cards: picks })}>确认并生成解读</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}