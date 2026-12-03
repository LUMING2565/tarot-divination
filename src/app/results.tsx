import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CardsLayout, categories, spreadMap } from './catalog';
import { actionLabels, cardCaption, cardLabels, copyText, downloadText, errorMessage, overviewLabels, readingMarkdown, sourceLabel } from './reading-text';
import type { Entry, Message, Pick, StreamOptions } from './types';
import { Heading, Link, Notice } from './ui';
import type { Navigate } from './ui';

const prompts = [
  '为什么这张牌出现在这个位置？',
  '这几张牌之间有什么联系？',
  '如果我改变当前做法，应该注意什么？',
  '能否进一步分析其中的矛盾？',
  '这次解读最重要的建议是什么？',
];

function Fold({ title, children, defaultOpen }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return <details className="panel reading-section" open={defaultOpen}><summary>{title}</summary><div className="section-body">{children}</div></details>;
}

function Highlights<T extends string>({ labels, data }: { labels: Record<T, string>; data: Record<T, string> }) {
  return (
    <div className="insight-grid">
      {(Object.keys(labels) as T[]).map((key) => <div className="insight" key={key}><strong className="insight-title">{labels[key]}</strong><p>{data[key]}</p></div>)}
    </div>
  );
}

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
    <section className="panel stack" aria-labelledby="chat-title">
      <div><h2 className="group-title" id="chat-title">继续追问</h2><p className="muted">沿着这次抽到的牌，探索还有哪些角度。</p></div>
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
      <div className="action-row">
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
    <div className="page shell stack">
      <div className="page-heading" style={{ marginBottom: 0 }}>
        <p className="eyebrow">{spread?.name ?? entry.reading.spreadId}{category ? ' · ' + category : ''}</p>
        <h1>{entry.reading.question || '开放式解读'}</h1>
        {!pending && <p className="meta"><span className="state-label">{sourceLabel(entry)}</span> {[entry.result.model, runtime, tokens !== undefined ? tokens + ' tokens' : ''].filter(Boolean).join(' · ')}</p>}
      </div>
      {entry.result.source === 'sample' && <Notice>预设 AI 解读示例 · 使用固定的演示牌阵。</Notice>}
      {problem && <Notice type="error">{problem} 已为当前牌阵保留本地规则解读。 <button className="button plain" type="button" onClick={retry}>重试 AI 解读</button></Notice>}
      <section className="panel stack" aria-labelledby="spread-heading">
        <h2 className="group-title" id="spread-heading">本次牌阵</h2>
        {spread ? <CardsLayout spread={spread} picks={entry.reading.cards} openCard={openCard} arranged /> : <p>{entry.reading.cards.map((_, index) => cardCaption(entry, index)).join(' / ') || '旧版记录未包含可识别的牌面。'}</p>}
      </section>
      {pending && <div className="panel stack"><p role="status">{theme ? '核心主题 · ' + theme : '模型正在解读当前牌阵…'}</p><div><button className="button secondary" type="button" onClick={cancel}>停止并查看本地解读</button></div></div>}
      {!pending && <div className="result-layout">
        <section className="stack" aria-label="解读内容">
          {entry.legacyText && <Fold title="原始解读" defaultOpen><p className="stream-preview">{entry.legacyText}</p></Fold>}
          {interpretation && <>
            <Fold title="整体解读" defaultOpen><Highlights labels={overviewLabels} data={interpretation.overview} /></Fold>
            <Fold title="单牌逐张解读" defaultOpen>
              {interpretation.cards.map((card, index) => <details key={index} className="card-reading"><summary>{cardCaption(entry, index)}</summary><dl className="attributes">
                {(Object.keys(cardLabels) as Array<keyof typeof cardLabels>).map((key) => <div key={key}><dt>{cardLabels[key]}</dt><dd>{card[key]}</dd></div>)}
              </dl></details>)}
            </Fold>
            <Fold title="牌与牌之间的联系" defaultOpen><div className="stack">{interpretation.relationships.map((item, index) => <div key={index} className="insight"><strong className="insight-title">{item.title}</strong><p>{item.analysis}</p></div>)}</div></Fold>
            <Fold title="专项问题分析" defaultOpen><div className="stack">{interpretation.specialized.map((item, index) => <div key={index} className="insight"><strong className="insight-title">{item.title}</strong><p>{item.analysis}</p></div>)}</div></Fold>
            <Fold title="行动建议" defaultOpen><Highlights labels={actionLabels} data={interpretation.actions} /></Fold>
            <Fold title="总结" defaultOpen><p>{interpretation.summary}</p></Fold>
          </>}
        </section>
        <aside className="stack">
          <Chat key={entry.id} entry={entry} enabled={canAsk} ask={ask} update={update} navigate={navigate} />
          <div className="panel stack">
            <h2 className="group-title">留存这次解读</h2>
            <div className="action-row">
              <button className="button primary" type="button" onClick={save} disabled={saved}>{saved ? '已保存' : '保存本次解读'}</button>
              <button className="button secondary" type="button" onClick={() => { void copy(false); }}>复制解读</button>
              <button className="button secondary" type="button" onClick={() => downloadText('tarot-' + entry.id.replace(/[^a-zA-Z0-9_-]/g, '') + '.md', readingMarkdown(entry), 'text/markdown;charset=utf-8')}>导出 Markdown</button>
              <button className="button secondary" type="button" onClick={() => { void copy(true); }}>分享牌阵</button>
            </div>
            <p className="meta">分享仅包含牌、正逆位和牌位。记录与全文导出包含你写下的内容。</p>
            {notice && <Notice type={notice.type}>{notice.text}</Notice>}
            <Link href="/read" onNavigate={navigate} className="button plain">重新开始</Link>
          </div>
        </aside>
      </div>}
    </div>
  );
}