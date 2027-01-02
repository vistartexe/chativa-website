'use client';
import { useEffect, useState } from 'react';
import Icon, { InfoTip } from './Icons';
import ResetButton from './ResetButton';
import { usePrefs } from './PrefsProvider';
import { fieldNames, services } from '../lib/integration-fields';

export default function Integrations({ edits, setEdits, version, say }) {
  const { t } = usePrefs();
  const [configured, setConfigured] = useState(null);
  const [problem, setProblem] = useState(null);
  const [revealed, setRevealed] = useState({});
  const [shown, setShown] = useState({});
  const [asking, setAsking] = useState(null);
  const [password, setPassword] = useState('');
  const url = '/api/settings/integrations';
  const [cron, setCron] = useState(null);
  async function makeSecret() {
    if (!confirm(t('integrations.newSecretConfirm'))) return;
    const d = await fetch(`${url}/cron`, { method: 'POST' }).then((r) => r.json()).catch(() => ({ error: 'integrations.unavailable' }));
    if (d.error) say(d.error); else setCron(d);
  }
  useEffect(() => {
    setRevealed({});
    fetch(url).then((r) => r.json()).then((d) => { setConfigured(d.configured || null); setProblem(d.error || null); })
      .catch(() => setProblem('integrations.unavailable'));
  }, [version]);
  // Revealed values hide again after a minute without typing.
  useEffect(() => {
    if (!Object.keys(revealed).length) return;
    const timer = setTimeout(() => setRevealed({}), 60000);
    return () => clearTimeout(timer);
  }, [revealed, edits]);
  const without = (set, k) => set(({ [k]: gone, ...rest }) => rest);
  const closeAsk = () => { setAsking(null); setPassword(''); };
  async function reveal(e) {
    e.preventDefault();
    const field = asking;
    try {
      const r = await fetch(`${url}/reveal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ field, password }) });
      const d = await r.json();
      if (!r.ok) return say(d.error);
      setRevealed((v) => ({ ...v, [field]: d.value }));
      closeAsk();
    } catch { say('integrations.unavailable'); }
  }
  const row = (k) => {
    const edited = edits[k] !== undefined;
    const saved = configured?.[k];
    const open = revealed[k] !== undefined || Boolean((edited || !saved) && shown[k]);
    const eye = () => {
      if (revealed[k] !== undefined) without(setRevealed, k);
      else if (saved && !edited) setAsking(k);
      else setShown((s) => ({ ...s, [k]: !s[k] }));
    };
    return <div key={k}>
      <div className="field-head is-row">
        <label htmlFor={`int-${k}`}>{t(`integrations.${k}`)}</label>
        <InfoTip text={t(`integrations.${k}.tip`)} />
        <ResetButton disabled={!edited} onReset={() => without(setEdits, k)} />
      </div>
      <div className="secret-input-wrap">
        <input id={`int-${k}`} type={open ? 'text' : 'password'} autoComplete="new-password" spellCheck="false" disabled={!configured}
          placeholder={saved ? '••••••••••••' : ''} value={edits[k] ?? revealed[k] ?? ''}
          onChange={(e) => e.target.value === (revealed[k] ?? '') ? without(setEdits, k) : setEdits((v) => ({ ...v, [k]: e.target.value }))} />
        <button type="button" disabled={!configured} aria-label={t(open ? 'integrations.hide' : 'integrations.show')} onClick={eye}><Icon name={open ? 'eyeOff' : 'eye'} /></button>
      </div>
    </div>;
  };
  return <section className="panel">
    <h3>{t('integrations.title')}</h3>
    {problem && <p className="alert tone-error" role="alert">{t(problem)}</p>}
    {services.map((service) => fieldNames.filter((k) => k.startsWith(service)).map(row))}
    <button type="button" disabled={!configured} onClick={makeSecret}>{t('integrations.newSecret')}</button>
    {cron && <div className="cron-secret"><p className="hint">{t('integrations.cronHelp')}</p><code>{cron.url}</code><code>Authorization: {cron.header}</code></div>}
    {asking && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeAsk()} onKeyDown={(e) => e.key === 'Escape' && closeAsk()}>
      <form className="modal-card" role="dialog" aria-modal="true" aria-labelledby="reveal-title" onSubmit={reveal}>
        <h3 id="reveal-title">{t('integrations.enterPassword')}</h3>
        <input type="password" autoFocus required autoComplete="current-password" aria-label={t('login.password')} value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="row"><button>{t('integrations.show')}</button><button type="button" onClick={closeAsk}>{t('common.cancel')}</button></div>
      </form>
    </div>}
  </section>;
}
