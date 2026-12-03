import { useRef, useState } from 'react';
import { cardMap, spreadMap } from './catalog';
import { downloadText, errorMessage, sourceLabel } from './reading-text';
import type { Entry } from './types';
import { Heading, Link, Notice } from './ui';
import type { Navigate } from './ui';

const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

export function History({ entries, navigate, remove, importRecords, exportRecords }: {
  entries: Entry[];
  navigate: Navigate;
  remove: (id: string) => void;
  importRecords: (content: string) => number;
  exportRecords: () => string;
}) {
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const visible = [...entries]
    .filter((entry) => [
      entry.reading.question, spreadMap.get(entry.reading.spreadId)?.name ?? entry.reading.spreadId, entry.result.model,
      ...entry.reading.cards.map((pick) => cardMap.get(pick.id)?.name ?? pick.id),
    ].join(' ').toLowerCase().includes(needle))
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

  async function readImport(file: File) {
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('文件超过 4 MB。请分批导入历史记录。');
      const count = importRecords(await file.text());
      setNotice({ type: 'success', text: count ? '已导入 ' + count + ' 条记录。' : '记录已存在或文件中没有新记录。' });
    } catch (error) { setNotice({ type: 'error', text: errorMessage(error) }); }
  }

  return (
    <div className="page shell">
      <Heading title="历史记录" description="回看记录、搜索过往问题，或备份到文件。" />
      <div className="tabs-toolbar">
        <input type="search" placeholder="搜索问题、牌阵、牌名或模型" aria-label="搜索历史记录" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button className="button secondary" type="button" onClick={() => fileInput.current?.click()}>导入 JSON</button>
        <button className="button secondary" type="button" onClick={() => downloadText('tarot-ai-history.json', exportRecords(), 'application/json;charset=utf-8')}>导出 JSON</button>
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) void readImport(file);
        event.currentTarget.value = '';
      }} />
      <div className="history-list">
        {notice && <Notice type={notice.type}>{notice.text}</Notice>}
        {visible.map((entry) => {
          const label = entry.reading.question || '开放式解读';
          const date = new Date(entry.createdAt);
          return (
            <article className="panel history-row" key={entry.id}>
              <Link href={'/history/' + encodeURIComponent(entry.id)} onNavigate={navigate}>
                <h2>{label}</h2>
                <span className="meta">{[spreadMap.get(entry.reading.spreadId)?.name ?? entry.reading.spreadId, sourceLabel(entry), entry.result.model, Number.isFinite(date.getTime()) ? formatDate.format(date) : ''].filter(Boolean).join(' · ')}</span>
              </Link>
              <button type="button" className="button danger" aria-label={'删除记录：' + label} onClick={() => {
                if (!window.confirm('删除这条记录？')) return;
                try { remove(entry.id); }
                catch (error) { setNotice({ type: 'error', text: errorMessage(error) }); }
              }}>删除</button>
            </article>
          );
        })}
        {!visible.length && <section className="panel empty"><h2 className="group-title">{needle ? '没有匹配的解读' : '历史记录为空'}</h2>
          {needle ? <button className="button secondary" onClick={() => setQuery('')}>清除搜索</button> : <Link href="/read" onNavigate={navigate} className="button primary">开始解读</Link>}
        </section>}
      </div>
    </div>
  );
}