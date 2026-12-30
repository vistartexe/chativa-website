'use client';
import { useRef, useState } from 'react';
import { isDue } from '../lib/stats';
import { notifyOn, setNotify } from '../lib/prefs';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

export function RemindInput({ message, change }) {
  const { t } = usePrefs();
  const d = message.remind_at && new Date(message.remind_at);
  const local = d ? new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  return <label>{t('reminders.remindMe')} <input type="datetime-local" style={{ width: 'auto' }} key={local} defaultValue={local}
    onBlur={(e) => e.target.value !== local && change(message.id, { remind_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>;
}

export default function Reminders({ messages, names, change, Send, say, go }) {
  const { t, lang } = usePrefs();
  const reload = (id) => change(id, {});
  const [enabled, setEnabled] = useState(notifyOn);
  const [shaking, setShaking] = useState(false);
  const shakeTimer = useRef(0);
  async function toggle() {
    clearTimeout(shakeTimer.current);
    if (enabled) {
      setNotify(false); setEnabled(false); setShaking(false);
      return say('reminders.off');
    }
    setShaking(true);
    shakeTimer.current = setTimeout(() => setShaking(false), 500);
    const granted = typeof Notification !== 'undefined'
      && (Notification.permission === 'granted' || await Notification.requestPermission() === 'granted');
    if (!granted) return say('reminders.blocked');
    setNotify(true); setEnabled(true); say('reminders.on');
  }
  const list = messages.filter((m) => m.remind_at && !['sent', 'archived'].includes(m.status))
    .sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at));
  return <>
    <p>{t('reminders.openOnly')}</p>
    <button type="button" className={enabled ? 'notif-btn is-on' : 'notif-btn'} onClick={toggle}>
      <Icon name="bell" className={shaking ? 'bell-shake' : ''} />{t(enabled ? 'reminders.disable' : 'reminders.enable')}
    </button>
    {!list.length && <p>{t('reminders.empty')} <button className="inline-action" onClick={() => go('Drafts')}>{t('common.goTo', { page: t('page.Drafts') })}</button></p>}
    {list.map((m) => <div className="bubble" key={m.id}>
      <p>{isDue(m) ? <b>{t('reminders.due')}</b> : new Date(m.remind_at).toLocaleString(lang === 'id' ? 'id-ID' : undefined)}</p>
      <div style={{ whiteSpace: 'pre-wrap' }}>{m.final_text}</div>
      <Send phone={m.phone_e164} name={names[m.phone_e164]} text={m.final_text} onOpen={() => ['draft', 'ready'].includes(m.status) && change(m.id, { status: 'opened' })}
        direct={{ body: { messageId: m.id }, onDone: reload }} />
      <div className="row">
        <RemindInput message={m} change={change} />
        <button onClick={() => change(m.id, { status: 'sent' })}>{t('common.markSent')}</button>
        <button onClick={() => change(m.id, { remind_at: null })}>{t('reminders.clear')}</button>
      </div>
    </div>)}
  </>;
}
