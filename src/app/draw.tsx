import { useState } from 'react';
import { pickCard, shuffleDeck } from '../tarot/index.js';
import { CardsLayout, categories, spreadMap, spreads, SpreadTile } from './catalog';
import type { Pick, Reading } from './types';
import { Heading, Icon } from './ui';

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
  const categoryInfo = categories.find((item) => item.id === category);
  const remaining = spread.positions.length - picks.length;
  const ready = remaining === 0;

  function shuffle() {
    setShuffled(shuffleDeck());
    setChosen([]);
    setPicks([]);
    setShuffleCount((count) => count + 1);
  }

  function pick(index: number) {
    if (ready || chosen.includes(index)) return;
    const card = pickCard(shuffled, index, picks.length) as unknown as Pick;
    setChosen([...chosen, index]);
    setPicks([...picks, { id: card.id, reversed: card.reversed }]);
  }

  return (
    <div className="page shell">
      <Heading title="开始解读" description="写下当下的困惑，选一个能帮你展开思考的牌阵。" />
      <nav className="flow-nav" aria-label="解读步骤">
        {['想一想你的问题', '选择牌阵', '抽牌并确认'].map((label, index) => <span key={label} aria-current={step === index + 1 ? 'step' : undefined}>{label}</span>)}
      </nav>
      {step === 1 && (
        <div className="split-layout">
          <section className="panel stack" aria-labelledby="question-heading">
            <h2 className="group-title" id="question-heading">你想探索什么？</h2>
            <div className="chip-row" aria-label="问题类型">
              {categories.map((item) => <button className="chip" type="button" key={item.id} aria-pressed={item.id === category} onClick={() => setCategory(item.id)}>{item.name}</button>)}
            </div>
            <label className="field">你的问题 <span className="screen-reader">（选填）</span>
              <textarea placeholder="写下一件你正在考虑的事，或留空做一次开放式解读。" maxLength={500} value={question} onChange={(event) => setQuestion(event.target.value)} />
              <small>选填 · {question.length}/500</small>
            </label>
            <div className="action-row"><button className="button primary" type="button" onClick={() => setStep(2)}>选择牌阵</button></div>
          </section>
          <aside className="panel tint stack">
            <h2 className="group-title">提问示例</h2>
            {categoryInfo?.examples.map((example) => <button type="button" key={example} onClick={() => setQuestion(example)} className="button secondary">{example}</button>)}
          </aside>
        </div>
      )}
      {step === 2 && (
        <div className="split-layout">
          <section className="stack" aria-label="可选牌阵">
            <div className="spread-grid">{spreads.map((item) => <SpreadTile key={item.id} spread={item} selected={item.id === spread.id} onSelect={() => setSpread(item)} />)}</div>
            <div className="action-row">
              <button className="button secondary" type="button" onClick={() => setStep(1)}>上一步</button>
              <button className="button primary" type="button" onClick={() => { shuffle(); setStep(3); }}><Icon name="shuffle" size={18} />洗牌并开始</button>
            </div>
          </section>
          <aside className="panel stack">
            <div><h2 className="group-title">{spread.name}</h2><p className="muted">{spread.description}</p></div>
            <ol className="position-list">
              {spread.positions.map((position, index) => <li key={index}><strong>{position.name}</strong><div className="meta">{position.meaning}</div></li>)}
            </ol>
          </aside>
        </div>
      )}
      {step === 3 && (
        <div className="stack">
          <section className="panel stack">
            <div className="section-head" style={{ marginBottom: 0 }}>
              <div><h2 className="group-title">{spread.name}</h2><p className="muted" role="status">{ready ? '牌已揭开。确认后生成解读。' : '请为「' + spread.positions[picks.length].name + '」选一张牌。'}</p></div>
              <span className="state-label lavender">{picks.length} / {spread.positions.length}</span>
            </div>
            <CardsLayout spread={spread} picks={picks} openCard={openCard} />
          </section>
          <section className="panel stack" aria-label="洗过的牌">
            <div className="deck-tray" key={shuffleCount}>
              {shuffled.slice(0, 18).map((_, index) => <button className="deck-card" type="button" key={index} disabled={ready || chosen.includes(index)} aria-label={'揭开第 ' + (index + 1) + ' 张牌'} onClick={() => pick(index)}><Icon size={23} /></button>)}
            </div>
            <div className="action-row">
              <button className="button secondary" type="button" onClick={() => setStep(2)}>调整牌阵</button>
              <button className="button secondary" type="button" onClick={shuffle}><Icon name="shuffle" size={17} />重新洗牌</button>
              <button className="button primary" type="button" disabled={!ready} onClick={() => confirmReading({ question: question.trim(), category, spreadId: spread.id, cards: picks })}>确认并生成解读</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}