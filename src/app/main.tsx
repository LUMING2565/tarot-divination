import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CardDialog, Home, Library, spreadMap } from './catalog';
import { Draw } from './draw';
import { History } from './history';
import { errorMessage } from './reading-text';
import { Results } from './results';
import { SettingsPage } from './settings';
import { Heading, Icon, Link, Notice } from './ui';
import { getFavorites, getHistory, putHistory, removeHistory, exportHistory, importHistory, setFavorites, getSettings, setSettings, clearSettings, providers, localResult, getSample, interpret, follow, check } from './integrations';
import type { Entry, Pick, Reading, Settings } from './types';
import './styles.css';

const nav = [['/', '首页'], ['/read', '开始解读'], ['/library', '塔罗牌库'], ['/history', '历史记录'], ['/settings', 'AI 设置']] as const;
const activeKey = 'tarot-ai:active-reading';

function getActive(): Entry | undefined {
  try {
    const raw = sessionStorage.getItem(activeKey);
    if (!raw) return;
    const entry = JSON.parse(raw);
    if (typeof entry.id === 'string' && Array.isArray(entry.messages) && Array.isArray(entry.reading?.cards) && entry.result?.interpretation) return entry;
  } catch { /* A browser storage restriction can leave this view empty after a refresh. */ }
}

function keepActive(entry: Entry) {
  try { sessionStorage.setItem(activeKey, JSON.stringify(entry)); } catch { /* The on-screen reading remains available. */ }
}

function getURL() {
  return window.location.pathname + window.location.search;
}

function App() {
  const [url, setURL] = useState(getURL);
  const [settings, setModelSettings] = useState<Settings>(getSettings);
  const [entries, setEntries] = useState<Entry[]>(getHistory);
  const [favorites, setFavoriteIds] = useState<string[]>(getFavorites);
  const [active, setActive] = useState<Entry | undefined>(() => getActive() ?? (location.pathname.replace(/\/$/, '') === '/result' ? getSample() : undefined));
  const [card, setCard] = useState<Pick>();
  const [pending, setPending] = useState(false);
  const [partial, setPartial] = useState('');
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const pathname = url.split('?')[0].replace(/\/$/, '') || '/';
  const isHistoryEntry = pathname.startsWith('/history/');
  const activePage = isHistoryEntry ? '/history' : pathname === '/result' ? '/read' : pathname;
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    function pop() {
      request.current?.abort();
      setURL(getURL());
      setNotice('');
      setCard(undefined);
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    document.title = 'Tarot AI · ' + (nav.find(([path]) => path === activePage)?.[1] ?? '塔罗自我探索');
  }, [activePage]);

  function navigate(next: string) {
    if (getURL() !== next) window.history.pushState({}, '', next);
    if (!next.startsWith('/result')) request.current?.abort();
    setURL(next);
    setNotice('');
    setCard(undefined);
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }

  function showSample() {
    request.current?.abort();
    const sample = getSample();
    setActive(sample);
    keepActive(sample);
    setProblem('');
    setPending(false);
    setPartial('');
    navigate('/result');
  }

  function start(reading: Reading) {
    request.current?.abort();
    const entry: Entry = {
      id: globalThis.crypto.randomUUID(), createdAt: new Date().toISOString(),
      reading, result: localResult(reading), messages: [],
    };
    setActive(entry);
    setProblem('');
    setPartial('');
    keepActive(entry);
    navigate('/result');
    if (settings.provider !== 'demo') void runModel(entry);
  }

  async function runModel(entry: Entry) {
    if (settings.provider === 'demo') {
      setProblem('当前使用演示模式。请在 AI 设置中选择模型。');
      return;
    }
    request.current?.abort();
    const call = new AbortController();
    request.current = call;
    setPending(true);
    setProblem('');
    setPartial('');
    try {
      const result = await interpret(entry.reading, settings, {
        signal: call.signal,
        onDelta: (chunk) => { if (!call.signal.aborted) setPartial((written) => (written + chunk).slice(0, 8000)); },
      });
      if (call.signal.aborted) return;
      const resolved = { ...entry, result };
      setActive(resolved);
      if (entries.some((item) => item.id === resolved.id)) save(resolved);
      keepActive(resolved);
    } catch (error) {
      if (!call.signal.aborted) setProblem(errorMessage(error));
    } finally {
      if (request.current === call) {
        request.current = null;
        setPending(false);
        setPartial('');
      }
    }
  }

  function save(entry: Entry) {
    try {
      setEntries(putHistory(entry));
      if (active?.id === entry.id) keepActive(entry);
    }
    catch (error) { setNotice(errorMessage(error)); }
  }

  function updateMessages(entry: Entry, messages: Entry['messages']) {
    const updated = { ...entry, messages };
    if (active?.id === entry.id) {
      setActive(updated);
      keepActive(updated);
    }
    if (entries.some((item) => item.id === entry.id)) save(updated);
  }

  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    try { setFavorites(next); setFavoriteIds(next); }
    catch (error) { setNotice(errorMessage(error)); }
  }

  function updateSettings(value: Settings) {
    const stored = setSettings(value);
    setModelSettings(stored);
    return stored;
  }

  let historical: Entry | undefined;
  if (isHistoryEntry) {
    try { historical = entries.find((item) => item.id === decodeURIComponent(pathname.slice('/history/'.length))); }
    catch { historical = undefined; }
  }
  const entry = isHistoryEntry ? historical : active;
  let page;
  if (pathname === '/') page = <Home navigate={navigate} openCard={setCard} onSample={showSample} />;
  else if (pathname === '/read') page = <Draw key={url} initialSpread={new URLSearchParams(url.split('?')[1]).get('spread')} openCard={setCard} confirmReading={start} />;
  else if (pathname === '/library') page = <Library favorites={favorites} toggle={toggleFavorite} openCard={setCard} />;
  else if (pathname === '/history') page = <History entries={entries} navigate={navigate} remove={(id) => setEntries(removeHistory(id))} importRecords={(content) => {
    const incoming = importHistory(content);
    setEntries(incoming.entries);
    return incoming.added;
  }} exportRecords={() => exportHistory(entries)} />;
  else if (pathname === '/settings') page = <SettingsPage settings={settings} providers={providers} store={updateSettings} reset={() => {
    const defaults = clearSettings();
    setModelSettings(defaults);
    return defaults;
  }} test={check} />;
  else if ((pathname === '/result' || isHistoryEntry) && entry) page = (
    <Results key={entry.id} entry={entry} pending={!isHistoryEntry && pending} partial={partial} problem={isHistoryEntry ? '' : problem}
      cancel={() => request.current?.abort()} retry={() => { void runModel(entry); }}
      saved={entries.some((record) => record.id === entry.id)} save={() => save(entry)}
      openCard={setCard} navigate={navigate} canAsk={settings.provider !== 'demo' && spreadMap.get(entry.reading.spreadId)?.positions.length === entry.reading.cards.length}
      ask={(messages, options) => follow(entry.reading, messages, settings, { ...options, initialSummary: [entry.result.interpretation?.overview.theme, entry.result.interpretation?.actions.now, entry.result.interpretation?.summary, entry.legacyText].filter(Boolean).join('。') })}
      update={(messages) => updateMessages(entry, messages)} />
  );
  else page = <div className="page shell stack"><Heading title={isHistoryEntry ? '找不到这条记录' : pathname === '/result' ? '还没有可查看的解读' : '页面未找到'} /><div><Link href={isHistoryEntry ? '/history' : '/read'} onNavigate={navigate} className="button primary">{isHistoryEntry ? '返回历史记录' : '开始解读'}</Link></div></div>;

  return (
    <>
      <a className="skip-link" href="#main">跳转到内容</a>
      <header className="site-header">
        <div className="shell header-inner">
          <Link href="/" onNavigate={navigate} className="brand"><span className="brand-mark"><Icon size={23} /></span><span className="brand-text">Tarot AI</span></Link>
          <nav className="header-nav" aria-label="主导航">
            {nav.map(([path, label]) => <Link key={path} href={path} onNavigate={navigate} current={activePage === path}>{label}</Link>)}
          </nav>
        </div>
      </header>
      <main className="main-content" id="main" ref={mainRef} tabIndex={-1}>
        {notice && <div className="shell" style={{ marginTop: 12 }}><Notice type="error">{notice}</Notice></div>}
        {page}
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner"><span>Tarot AI · 用塔罗做一次自我观察。</span><a href="https://github.com/LUMING2565/tarot-divination" target="_blank" rel="noreferrer">GitHub 项目</a></div>
      </footer>
      {card && <CardDialog key={card.id + card.reversed} pick={card} onClose={() => setCard(undefined)} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);