'use client';
import { isDue } from '../lib/stats';

export function RemindInput({ message, change }) {
  const d = message.remind_at && new Date(message.remind_at);
  const local = d ? new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  return <label>Remind me <input type="datetime-local" style={{ width: 'auto' }} key={local} defaultValue={local}
    onBlur={(e) => e.target.value !== local && change(message.id, { remind_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>;
}

export default function Reminders({ messages, names, change, Send, say, go }) {
  const list = messages.filter((m) => m.remind_at && !['sent', 'archived'].includes(m.status))
    .sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at));
  return <>
    <p>Reminders appear only while Chativa is open in a browser tab.</p>
    <button onClick={async () => say(typeof Notification !== 'undefined' && await Notification.requestPermission() === 'granted'
      ? 'Notifications are on.' : 'This browser isn’t allowing notifications. Due reminders still show here.')}>Turn on notifications</button>
    {!list.length && <p>No reminders yet. Set a time on any saved draft. <button onClick={() => go('Drafts')}>Go to Drafts</button></p>}
    {list.map((m) => <div className="bubble" key={m.id}>
      <p>{isDue(m) ? <b>Due now</b> : new Date(m.remind_at).toLocaleString()}</p>
      <div style={{ whiteSpace: 'pre-wrap' }}>{m.final_text}</div>
      <Send phone={m.phone_e164} name={names[m.phone_e164]} text={m.final_text} onOpen={() => ['draft', 'ready'].includes(m.status) && change(m.id, { status: 'opened' })} />
      <div className="row">
        <RemindInput message={m} change={change} />
        <button onClick={() => change(m.id, { status: 'sent' })}>Mark as sent</button>
        <button onClick={() => change(m.id, { remind_at: null })}>Clear reminder</button>
      </div>
    </div>)}
  </>;
}
