import { useEffect, useRef, useState } from 'react';
import type { Settings as ModelSettings } from './types';
import { errorMessage } from './reading-text';
import { Heading, Notice } from './ui';

export type ProviderOption = { id: string; name: string; baseURL: string; model: string };
type TestResult = { model?: string; elapsedMs?: number };

export function SettingsPage({ settings, providers, store, reset, test }: {
  settings: ModelSettings;
  providers: ProviderOption[];
  store: (value: ModelSettings) => ModelSettings;
  reset: () => ModelSettings;
  test: (value: ModelSettings, signal: AbortSignal) => Promise<TestResult>;
}) {
  const [draft, setDraft] = useState(settings);
  const [visible, setVisible] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' }>();
  const request = useRef<AbortController | null>(null);
  const isDemo = draft.provider === 'demo';
  useEffect(() => () => request.current?.abort(), []);

  function update<K extends keyof ModelSettings>(name: K, value: ModelSettings[K]) {
    setDraft((previous) => ({ ...previous, [name]: value }));
    setNotice(undefined);
  }

  function choose(id: string) {
    const option = providers.find((provider) => provider.id === id);
    if (!option) return;
    setDraft((previous) => ({ ...previous, provider: id, baseURL: option.baseURL, model: option.model, apiKey: '' }));
    setNotice(undefined);
    setVisible(false);
  }

  async function check() {
    if (request.current || isDemo) return;
    const call = new AbortController();
    request.current = call;
    setTesting(true);
    setNotice(undefined);
    try {
      const result = await test(draft, call.signal);
      if (!call.signal.aborted) {
        const time = result.elapsedMs !== undefined ? '，耗时 ' + (result.elapsedMs / 1000).toFixed(1) + ' 秒' : '';
        setNotice({ type: 'success', text: '连接成功' + (result.model ? ' · ' + result.model : '') + time + '。' });
      }
    } catch (error) {
      if (!call.signal.aborted) setNotice({ type: 'error', text: errorMessage(error) });
    } finally {
      if (request.current === call) { request.current = null; setTesting(false); }
    }
  }

  return (
    <div className="page shell">
      <Heading title="AI 设置" description="选择模型，或使用无需密钥的本地解读。" />
      <div className="settings-grid">
        <form className="panel stack" onSubmit={(event) => {
          event.preventDefault();
          try {
            setDraft(store(draft));
            setNotice({ type: 'success', text: '配置已保存。' });
          } catch (error) { setNotice({ type: 'error', text: errorMessage(error) }); }
        }}>
          <label className="field">服务商<select value={draft.provider} onChange={(event) => choose(event.target.value)} disabled={testing}>
            {providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
          </select></label>
          {!isDemo && (
            <>
              <label className="field">API Base URL
                <input className="input" type="url" autoComplete="off" spellCheck={false} placeholder="https://api.example.com/v1" value={draft.baseURL} onChange={(event) => update('baseURL', event.target.value)} disabled={testing} />
                <small>自定义网关地址由当前部署的服务端配置授权。</small>
              </label>
              <label className="field">API Key
                <input className="input" type={visible ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={draft.apiKey} placeholder="使用服务端密钥时留空" onChange={(event) => update('apiKey', event.target.value)} disabled={testing} />
              </label>
              <label className="toggle-row"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} />显示密钥</label>
              <label className="field">模型名称
                <input className="input" type="text" autoComplete="off" spellCheck={false} maxLength={120} value={draft.model} onChange={(event) => update('model', event.target.value)} disabled={testing} />
              </label>
              <div className="form-columns">
                <label className="field">Temperature
                  <input className="input" type="number" min="0" max="2" step="0.05" required value={Number.isFinite(draft.temperature) ? draft.temperature : ''} onChange={(event) => update('temperature', event.target.valueAsNumber)} disabled={testing} />
                </label>
                <label className="field">最大输出长度
                  <input className="input" type="number" min="128" max="16384" step="1" required value={Number.isFinite(draft.maxTokens) ? draft.maxTokens : ''} onChange={(event) => update('maxTokens', event.target.valueAsNumber)} disabled={testing} />
                </label>
              </div>
              <label className="toggle-row"><input type="checkbox" checked={draft.stream} onChange={(event) => update('stream', event.target.checked)} disabled={testing} />流式输出</label>
            </>
          )}
          <div className="action-row">
            <button className="button primary" type="submit" disabled={testing}>保存配置</button>
            {!isDemo && <button className="button secondary" type="button" disabled={testing} onClick={() => { void check(); }}>{testing ? '正在测试…' : '测试连接'}</button>}
            <button className="button plain" type="button" disabled={testing} onClick={() => {
              try { setDraft(reset()); setVisible(false); setNotice({ type: 'success', text: '已恢复默认配置。' }); }
              catch (error) { setNotice({ type: 'error', text: errorMessage(error) }); }
            }}>恢复默认配置</button>
          </div>
          {notice && <Notice type={notice.type}>{notice.text}</Notice>}
        </form>
        <aside className="panel tint stack">
          <h2 className="group-title">密钥与数据</h2>
          <p>自带密钥仅在当前页面会话的内存里保留，刷新后需要重新输入。模型请求经这个网站的服务端转发，请只向可信的部署提交密钥。</p>
          <p>使用 AI 时，问题、牌阵和相关追问会发给所选服务商。选择演示模式即可在浏览器内完成本地解读。</p>
        </aside>
      </div>
    </div>
  );
}