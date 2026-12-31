'use client';
import { useState } from 'react';
import { formatDateTime } from '../lib/date';
import { usePrefs } from './PrefsProvider';
const local = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
let sending = false; // one send at a time across every card
export default function Direct({ body, status, at, error, onDone, schedule = true, say }) {
  const { t, lang } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState('');
  const [sent, setSent] = useState(null);
  async function send() {
    if (sending) return say?.('send.wait');
    sending = true;
    try { await call('/api/whatsapp/send', {}, 'send.sent'); } finally { sending = false; }
  }
  async function call(url, extra, ok, method = 'POST') {
    setBusy(true);
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }) });
      const d = await r.json();
      say?.(r.ok ? ok : d.error);
      if (r.ok && url === '/api/whatsapp/send') setSent(body.text);
      if (d.id) onDone?.(d.id);
    } catch { say?.('common.noServer'); }
    finally { setBusy(false); }
  }
  if (status === 'sent') return null;
  return <div className="row">
    <button disabled={busy || sent === body.text} onClick={send}>{t(busy ? 'send.sending' : error ? 'send.retry' : 'send.now')}</button>
    {schedule && <>
    {[10, 20, 30, 60].map((m) => <button key={m} type="button" onClick={() => setWhen(local(Date.now() + m * 60000))}>{m === 60 ? t('schedule.oneHour') : `+${m}m`}</button>)}
    <input type="datetime-local" aria-label={t('schedule.label')} value={when} onChange={(e) => setWhen(e.target.value)} />
    <button disabled={busy || !when} onClick={() => call('/api/schedule', { scheduledAt: new Date(when).toISOString() }, 'schedule.scheduled')}>{t('schedule.btn')}</button>
    </>}
    {status === 'scheduled' && <>
      <span>{t('status.scheduled')}: {formatDateTime(at, lang)}</span>
      <button disabled={busy} onClick={() => call('/api/schedule', {}, 'schedule.cancelled', 'DELETE')}>{t('schedule.cancel')}</button>
    </>}
    {status === 'draft' && error && <span>{t(error)}</span>}
  </div>;
}
