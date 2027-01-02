'use client';
import { useEffect, useState } from 'react';
import { formatDateTime } from '../lib/date';
import { usePrefs } from './PrefsProvider';
import { InfoCircleIcon } from './Icons';
import { occupiedFrom, getActiveSendCooldown, isInsideCooldownWindow, findNextAvailableSlot, earliestFreeMinute, formatShiftDuration } from '../lib/cooldown';
import { shortId } from '../lib/notice';
const local = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
let sending = false; // one send at a time across every card

// rows are every loaded message: they hold the times the cooldown has to work around.
export default function Direct({ body, status, at, error, onDone, onSendStart, onSendComplete, rows = [], schedule = true, say, schedulingBusy, gatewayOffline, onGatewayOffline, onScheduleStart, onScheduleEnd }) {
  const { t, lang } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState('');
  // The exact time behind a preset: the picker only shows whole minutes.
  const [preset, setPreset] = useState(null);
  const [sent, setSent] = useState(null);
  const [, tick] = useState(0);
  // After "Mark as draft" the same text can be sent again.
  useEffect(() => setSent(null), [status]);
  const occupied = occupiedFrom(rows, body.messageId);
  const cooldown = getActiveSendCooldown(occupied.sent, Date.now());
  useEffect(() => {
    if (!cooldown.blocked) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown.blocked]);
  const picked = when && (preset?.value === when ? Date.parse(preset.iso) : new Date(when).getTime());
  // Presets were already moved clear, so only a time typed by hand can conflict here.
  const conflict = picked > Date.now() && preset?.value !== when && isInsideCooldownWindow(picked, occupied)
    ? earliestFreeMinute(picked, occupied) : null;
  // Cooldown warnings are only information; the rest open their message when clicked in the logs.
  const note = (key, vars) => say?.({ text: [key, { id: shortId(body.messageId), ...vars }],
    ...(!key.startsWith('note.cooldown') && { target: { kind: 'message', id: body.messageId } }) });

  async function send() {
    if (sending) return say?.('send.wait');
    sending = true;
    onSendStart?.(body.messageId);
    let ok = false;
    try { ok = await call('/api/whatsapp/send', {}, 'note.sent'); } finally { sending = false; onSendComplete?.(body.messageId, ok); }
  }
  async function call(url, extra, ok, method = 'POST') {
    setBusy(true);
    const scheduling = url === '/api/schedule';
    if (scheduling) onScheduleStart?.();
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }) });
      const d = await r.json();
      if (r.status === 429) note('note.cooldownWait', { n: d.retryAfterSec });
      else if (r.status === 409 && d.error === 'cooldown_conflict') note('note.cooldownConflict', { time: formatDateTime(d.nextAvailableAt, lang) });
      else if (!r.ok) { if (d.gatewayOffline) onGatewayOffline?.(); say?.(d.error); }
      else {
        if (d.shiftedByMs > 0) note('note.shifted', { duration: formatShiftDuration(d.shiftedByMs, lang) });
        note(ok);
        if (url === '/api/whatsapp/send') setSent(body.text);
        if (url === '/api/schedule' && method === 'POST') { setWhen(''); setPreset(null); }
      }
      if (d.id) onDone?.(d.id);
      return r.ok;
    } catch {
      if (scheduling) onGatewayOffline?.();
      say?.(scheduling ? 'schedule.gatewayOffline' : 'common.noServer'); return false;
    }
    finally { setBusy(false); if (scheduling) onScheduleEnd?.(); }
  }
  function pickPreset(minutes) {
    const slot = findNextAvailableSlot(Date.now() + minutes * 60000, occupied);
    const value = local(slot.scheduledAt.getTime());
    setWhen(value);
    setPreset({ value, iso: slot.scheduledAt.toISOString() });
    if (slot.shiftedByMs > 0) note('note.shifted', { duration: formatShiftDuration(slot.shiftedByMs, lang) });
  }
  function submit() {
    const auto = preset?.value === when;
    call('/api/schedule', { scheduledAt: auto ? preset.iso : new Date(when).toISOString(), autoShift: auto }, 'note.scheduled');
  }
  const locked = busy || schedulingBusy;
  if (status === 'sent') return null;
  return <div className="row schedule-controls">
    {(() => {
      const now = <button disabled={locked || cooldown.blocked || sent === body.text} onClick={send}>{t(busy ? 'send.sending' : error ? 'send.retry' : 'send.now')}</button>;
      if (!schedule) return now;
      if (gatewayOffline) return <>{now}<p className="alert tone-warning" role="alert"><InfoCircleIcon /><span>{t('schedule.gatewayOffline')}</span></p></>;
      return <div className="schedule-grid">
        <div className="schedule-quick-row">{now}
          {[10, 20, 30, 60].map((m) => <button key={m} type="button" disabled={locked} onClick={() => pickPreset(m)}>{m === 60 ? t('schedule.oneHour') : `+${m}m`}</button>)}
        </div>
        <input type="datetime-local" className="schedule-date-input" aria-label={t('schedule.label')} disabled={locked} value={when} onChange={(e) => { setWhen(e.target.value); setPreset(null); }} />
        <button className="schedule-submit-btn" disabled={locked || !when || !!conflict} onClick={submit}>{t('schedule.btn')}</button>
      </div>;
    })()}
    {status === 'scheduled' && <>
      <span>{t('status.scheduled')}: {formatDateTime(at, lang)}</span>
      <button disabled={locked} onClick={() => call('/api/schedule', {}, 'note.cancelled', 'DELETE')}>{t('schedule.cancel')}</button>
    </>}
    {cooldown.blocked && <p className="cooldown-caption">{t('note.cooldownWait', { n: Math.ceil(cooldown.remainingMs / 1000) })}</p>}
    {conflict && <p className="alert tone-warning" role="alert"><InfoCircleIcon /><span>{t('note.cooldownConflict', { time: formatDateTime(new Date(conflict).toISOString(), lang) })}</span></p>}
    {(status === 'draft' || status === 'unscheduled') && error && <span>{t(error)}</span>}
  </div>;
}
