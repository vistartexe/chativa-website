'use client';
import { isDue } from '../lib/stats';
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
  const list = messages.filter((m) => m.remind_at && !['sent', 'archived'].includes(m.status))
    .sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at));
  return <>
    <p>{t('reminders.openOnly')}</p>
    <button onClick={async () => say(typeof Notification !== 'undefined' && await Notification.requestPermission() === 'granted'
      ? 'reminders.on' : 'reminders.blocked')}>{t('reminders.enable')}</button>
    {!list.length && <p>{t('reminders.empty')} <button className="inline-action" onClick={() => go('Drafts')}>{t('common.goTo', { page: t('page.Drafts') })}</button></p>}
    {list.map((m) => <div className="bubble" key={m.id}>
      <p>{isDue(m) ? <b>{t('reminders.due')}</b> : new Date(m.remind_at).toLocaleString(lang === 'id' ? 'id-ID' : undefined)}</p>
      <div style={{ whiteSpace: 'pre-wrap' }}>{m.final_text}</div>
      <Send phone={m.phone_e164} name={names[m.phone_e164]} text={m.final_text} onOpen={() => ['draft', 'ready'].includes(m.status) && change(m.id, { status: 'opened' })} />
      <div className="row">
        <RemindInput message={m} change={change} />
        <button onClick={() => change(m.id, { status: 'sent' })}>{t('common.markSent')}</button>
        <button onClick={() => change(m.id, { remind_at: null })}>{t('reminders.clear')}</button>
      </div>
    </div>)}
  </>;
}
