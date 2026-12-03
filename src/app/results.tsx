import { useEffect, useRef, useState } from 'react';
import { CardImage, cardMap, CardsLayout, categories, spreadMap } from './catalog';
import { actionLabels, cardCaption, cardLabels, copyText, downloadText, errorMessage, overviewLabels, readingMarkdown, sourceLabel } from './reading-text';
import type { Entry, Message, Pick, StreamOptions } from './types';
import { Icon, Link, Notice } from './ui';
import type { Navigate } from './ui';
import { actionPieces, Block, cardPieces, Fold, Highlights, Notes, overviewPieces, PanelTitle, pieces, ResultIndex } from './result-pieces';
import './results.css';

const prompts = [
  '为什么这张牌出现在这个位置？',
  '这几张牌之间有什么联系？',
  '如果我改变当前做法，应该注意什么？',
  '能否进一步分析其中的矛盾？',
  '这次解读最重要的建议是什么？',
];

function Chat({ entry, enabled, ask, update, navigate }: {
  entry: Entry;
  enabled: boolean;
  ask: (messages: Message[], options: StreamOptions) => Promise<string>;
  update: (messages: Message[]) => void;
  navigate: Navigate;
}) {
  const [draft, setDraft] = useState('');
  const [question, setQuestion] = useState('');
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [showSample, setShowSample] = useState(false);
  const active = useRef<AbortController | null>(null);
  const messages = useRef<HTMLDivElement>(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
  }, [entry.messages, partial]);

  async function submit(text: string) {
    const query = text.trim();
    if (!query || active.current || !enabled) return;
    const call = new AbortController();
    active.current = call;
    setQuestion(query);
    setPartial('');
    setError('');
    setDraft('');
    const context: Message[] = [...entry.messages, { role: 'user', content: query }];
    try {
      const answer = await ask(context, { signal: call.signal, onDelta: (chunk) => setPartial((current) => current + chunk) });
      if (!call.signal.aborted) update([...context, { role: 'assistant', content: answer }]);
    } catch (err) {
      if (!call.signal.aborted) { setError(errorMessage(err)); setDraft(query); }
    } finally {
      if (active.current === call) {
        active.current = null;
        setQuestion('');
        setPartial('');
      }
    }
  }

  return (
    <section className="panel result-side tone-rose stack" id="reading-chat" aria-labelledby="chat-title">
      <div><PanelTitle id="chat-title" piece={pieces.chat}>继续追问</PanelTitle><p className="result-chat-intro muted">沿着这次抽到的牌，探索还有哪些角度。</p></div>
      {!enabled && (
        <div className="stack">
          <Link href="/settings" className="button secondary" onNavigate={navigate}>设置 AI 模型</Link>
          {entry.result.source === 'sample' && <>
            <button className="button plain" type="button" aria-expanded={showSample} onClick={() => setShowSample(!showSample)}>查看预设追问示例</button>
            {showSample && <Notice><strong>预设示例</strong><p>「星星」把建议落到持续修复上。先选一个一周内能重复的小动作，再观察它是否让你更接近想要的生活节奏。</p></Notice>}
          </>}
        </div>
      )}
      {(entry.messages.length > 0 || question) && (
        <div className="chat-window" ref={messages} aria-label="本次追问内容">
          {entry.messages.map((item, index) => <p className={'chat-message ' + item.role} key={index}><strong className="screen-reader">{item.role === 'user' ? '你' : 'AI'}</strong>{item.content}</p>)}
          {question && <><p className="chat-message user">{question}</p><p className="chat-message" role="status">{partial || 'AI 正在回复…'}</p></>}
        </div>
      )}
      {enabled && !entry.messages.length && !question && (
        <div className="chip-row">
          {prompts.map((prompt) => <button type="button" key={prompt} className="chip" onClick={() => setDraft(prompt)}>{prompt}</button>)}
        </div>
      )}
      {enabled && (
        <form className="chat-form" onSubmit={(event) => { event.preventDefault(); void submit(draft); }}>
          <label className="field"><span className="screen-reader">输入追问</span><textarea value={draft} maxLength={800} placeholder="向这个牌阵追问…" onChange={(event) => setDraft(event.target.value)} rows={2} /></label>
          <button type="submit" className="button primary" disabled={Boolean(question) || !draft.trim()}>发送</button>
        </form>
      )}
      {error && <Notice type="error">{error}</Notice>}
      <div className="action-row chat-actions">
        {question && <button className="button secondary" onClick={() => { active.current?.abort(); setDraft(question); }}>停止回答</button>}
        {entry.messages.length > 0 && <button type="button" className="button plain" disabled={Boolean(question)} onClick={() => { if (window.confirm('清空本次解读的所有追问？')) update([]); }}>清空对话</button>}
      </div>
    </section>
  );
}

function startOfTheme(text: string) {
  const match = /"theme"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(text);
  if (!match) return '';
  try { return String(JSON.parse(match[1])); } catch { return ''; }
}

export function Results({ entry, pending, partial, problem, cancel, retry, saved, save, navigate, openCard, ask, canAsk, update }: {
  entry: Entry;
  pending: boolean;
  partial: string;
  problem: string;
  cancel: () => void;
  retry: () => void;
  saved: boolean;
  save: () => void;
  navigate: Navigate;
  openCard: (pick: Pick) => void;
  ask: (messages: Message[], options: StreamOptions) => Promise<string>;
  canAsk: boolean;
  update: (messages: Message[]) => void;
}) {
  const [notice, setNotice] = useState<{ type: 'normal' | 'error' | 'success'; text: string }>();
  const spread = spreadMap.get(entry.reading.spreadId);
  const category = categories.find((item) => item.id === entry.reading.category)?.name;
  const interpretation = entry.result.interpretation;
  const usage = entry.result.usage;
  const tokens = usage?.total ?? usage?.total_tokens;
  const runtime = entry.result.elapsedMs === undefined ? '' : (entry.result.elapsedMs / 1000).toFixed(1) + ' 秒';
  const theme = startOfTheme(partial);

  async function copy(shared: boolean) {
    try {
      const text = readingMarkdown(entry, shared);
      if (shared && navigator.share) {
        try {
          await navigator.share({ title: '我的 Tarot AI 牌阵', text });
          setNotice({ type: 'success', text: '牌阵分享已提交。' });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
      await copyText(text);
      setNotice({ type: 'success', text: shared ? '已复制牌阵分享文本。' : '已复制解读。' });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setNotice({ type: 'error', text: '当前浏览器无法复制或分享。可下载 Markdown。' });
    }
  }

  return (
    <div className="page shell result-page">
      <header className="result-masthead">
        <div className="result-masthead-copy">
          <p className="result-breadcrumb"><Block piece={pieces.spread} small />{spread?.name ?? entry.reading.spreadId}{category ? ' · ' + category : ''}</p>
          <h1>{entry.reading.question || '开放式解读'}</h1>
          {!pending && (entry.result.source === 'sample'
            ? <p className="result-sample">预设 AI 解读示例 · 使用固定的演示牌阵。</p>
            : <p className="meta result-meta"><span className="state-label">{sourceLabel(entry)}</span> {[entry.result.model, runtime, tokens !== undefined ? tokens + ' tokens' : ''].filter(Boolean).join(' · ')}</p>)}
        </div>
        <div className="result-block-art" aria-hidden="true">
          <span className="result-glimmer glimmer-one"><Icon size={24} /></span>
          <span className="result-glimmer glimmer-two"><Icon size={16} /></span>
          <span className="toy-moon"><Block piece={pieces.individual} /></span>
          <span className="toy-sun"><Block piece={pieces.overview} /></span>
          <span className="toy-heart"><Block piece={pieces.summary} /></span>
        </div>
      </header>
      {problem && <Notice type="error">{problem} 已为当前牌阵保留本地规则解读。 <button className="button plain" type="button" onClick={retry}>重试 AI 解读</button></Notice>}
      <section className="panel result-board stack" aria-labelledby="spread-heading">
        <div className="result-board-heading">
          <PanelTitle id="spread-heading" piece={pieces.spread}>本次牌阵</PanelTitle>
          {entry.reading.cards.length > 0 && <span className="result-count">{entry.reading.cards.length} 张牌</span>}
        </div>
        {spread ? <CardsLayout spread={spread} picks={entry.reading.cards} openCard={openCard} arranged /> : <p>{entry.reading.cards.map((_, index) => cardCaption(entry, index)).join(' / ') || '旧版记录未包含可识别的牌面。'}</p>}
      </section>
      {pending && (
        <section className="panel result-side tone-lilac stack">
          <div className="result-progress"><Block piece={{ icon: 'clock', tone: 'lilac' }} /><p role="status">{theme ? '核心主题 · ' + theme : '模型正在解读当前牌阵…'}</p></div>
          <div><button className="button secondary" type="button" onClick={cancel}>停止并查看本地解读</button></div>
        </section>
      )}
      {!pending && <>
        <ResultIndex hasReading={Boolean(interpretation)} hasLegacy={Boolean(entry.legacyText)} />
        <div className="result-layout">
          <section className="stack" aria-label="解读内容">
            {entry.legacyText && <Fold id="reading-legacy" title="原始解读" piece={pieces.archive} defaultOpen><p className="stream-preview">{entry.legacyText}</p></Fold>}
            {interpretation && <>
              <Fold id="reading-overview" title="整体解读" piece={pieces.overview} defaultOpen>
                <Highlights labels={overviewLabels} data={interpretation.overview} icons={overviewPieces} />
              </Fold>
              <Fold id="reading-cards" title="单牌逐张解读" piece={pieces.individual} defaultOpen>
                <div className="result-card-list">
                  {interpretation.cards.map((card, index) => {
                    const pick = entry.reading.cards[index];
                    const pickedCard = pick && cardMap.get(pick.id);
                    const position = spread?.positions[index];
                    return (
                      <details key={index} className="card-reading tone-rose">
                        <summary>
                          {pickedCard ? <span className="result-card-thumb"><CardImage card={pickedCard} reversed={pick.reversed} /></span> : <Block piece={pieces.individual} />}
                          <span className="result-card-caption"><strong>{pickedCard?.name ?? cardCaption(entry, index)}</strong>{position && <small>{position.name}</small>}</span>
                          {pick && <span className={'result-orientation' + (pick.reversed ? ' is-reversed' : '')}>{pick.reversed ? '逆位' : '正位'}</span>}
                          <span className="result-chevron"><Icon name="chevron" size={16} /></span>
                        </summary>
                        <dl className="attributes result-card-attributes">
                          {(Object.keys(cardLabels) as Array<keyof typeof cardLabels>).map((key) => <div key={key}><dt><Block piece={cardPieces[key]} small />{cardLabels[key]}</dt><dd>{card[key]}</dd></div>)}
                        </dl>
                      </details>
                    );
                  })}
                </div>
              </Fold>
              <Fold id="reading-links" title="牌与牌之间的联系" piece={pieces.links} defaultOpen><Notes items={interpretation.relationships} type="links" /></Fold>
              <Fold id="reading-specialty" title="专项问题分析" piece={pieces.specialty} defaultOpen><Notes items={interpretation.specialized} type="specialty" /></Fold>
              <Fold id="reading-actions" title="行动建议" piece={pieces.actions} defaultOpen><Highlights labels={actionLabels} data={interpretation.actions} icons={actionPieces} /></Fold>
              <Fold id="reading-summary" title="总结" piece={pieces.summary} defaultOpen><p className="result-closing">{interpretation.summary}</p></Fold>
            </>}
          </section>
          <aside className="stack result-aside">
            <Chat key={entry.id} entry={entry} enabled={canAsk} ask={ask} update={update} navigate={navigate} />
            <section className="panel result-side tone-lemon stack" aria-labelledby="archive-title">
              <PanelTitle id="archive-title" piece={pieces.archive}>留存这次解读</PanelTitle>
              <div className="result-save-actions">
                <button className="button primary" type="button" onClick={save} disabled={saved}><Icon name="bookmark" size={17} />{saved ? '已保存' : '保存本次解读'}</button>
                <button className="button secondary" type="button" onClick={() => { void copy(false); }}><Icon name="copy" size={16} />复制解读</button>
                <button className="button secondary" type="button" onClick={() => downloadText('tarot-' + entry.id.replace(/[^a-zA-Z0-9_-]/g, '') + '.md', readingMarkdown(entry), 'text/markdown;charset=utf-8')}><Icon name="download" size={16} />导出 Markdown</button>
                <button className="button secondary" type="button" onClick={() => { void copy(true); }}><Icon name="share" size={16} />分享牌阵</button>
              </div>
              <p className="meta">分享只包含牌、正逆位和牌位。</p>
              {notice && <Notice type={notice.type}>{notice.text}</Notice>}
              <div><Link href="/read" onNavigate={navigate} className="button plain">重新开始</Link></div>
            </section>
          </aside>
        </div>
      </>}
    </div>
  );
}
