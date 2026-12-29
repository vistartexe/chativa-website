'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { normalize, waLink, isLong, approved } from '../lib/wa';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training from './Training';
import Batch from './Batch';
import Overview from './Overview';
import Guide from './Guide';
import PageHeader from './PageHeader';
import Reminders, { RemindInput } from './Reminders';
import { isDue } from '../lib/stats';

const choices = {
  tone: ['Friendly', 'Casual', 'Professional', 'Persuasive'],
  language: ['Indonesian', 'English'],
  length: ['Short', 'Medium', 'Long'],
  emoji: ['A few', 'None', 'Many'],
};
const groups = {
  'Start Here': ['Guide', 'Overview'],
  'Write & Send': ['Compose', 'Batch', 'Drafts', 'Reminders'],
  'Teach the AI': ['Contacts', 'Style Profiles', 'Training Data'],
  Preferences: ['Settings'],
};
const format = (t) => t.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((s, i) => {
  if (i % 2 === 0) return s;
  const Tag = { '*': 'b', _: 'i', '~': 's' }[s[0]];
  return <Tag key={i}>{s.slice(1, -1)}</Tag>;
});

function Send({ phone, name, text, onOpen }) {
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const link = waLink(phone, text);
  useEffect(() => setQr(''), [link]);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setNote('Copied. Paste it into the chat.');
    window.open(`https://wa.me/${phone}`);
    onOpen?.();
  };
  return <div className="row">
    <span>{name} +{phone}</span>
    {isLong(text)
      ? <button onClick={copy}>Copy text and open chat</button>
      : <a className="btn" href={link} target="_blank" rel="noreferrer" onClick={onOpen}>Open in WhatsApp</a>}
    {!isLong(text) && <button onClick={async () => setQr(await QRCode.toDataURL(link))}>Show QR code</button>}
    {qr && <img src={qr} alt="QR code for this message" />}
    <span role="status">{note}</span>
  </div>;
}

export default function Dashboard() {
  const [tab, setTab] = useState('Compose');
  const [form, setForm] = useState({ numbers: '', profile: '', prompt: '', incoming: '', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
  const [options, setOptions] = useState([]);
  const [original, setOriginal] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('all');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [train, setTrain] = useState(true);
  const [contacts, setContacts] = useState([]);
  const [prefs, setPrefs] = useState({ country: 'ID', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
  const started = useRef(0);
  const names = Object.fromEntries(contacts.map((c) => [c.phone_e164, c.display_name]));
  const apply = ({ user_id, ...p }) => { setPrefs(p); const { country, ...rest } = p; setForm((f) => ({ ...f, ...rest })); };
  const loadContacts = async () => {
    const { data, error } = await db().from('contacts').select('*').order('display_name');
    if (error) setNote(error.message); else setContacts(data);
    load();
  };
  useEffect(() => {
    loadContacts();
    db().from('user_settings').select('*').maybeSingle().then(({ data, error }) => { if (error) setNote(error.message); else if (data) apply(data); });
  }, []);
  const [profiles, setProfiles] = useState([]);
  const tried = useRef(new Set());
  const loadProfiles = async () => {
    const { data, error } = await db().from('style_profiles').select('*').order('name');
    if (error) return setNote(error.message);
    setProfiles(data);
    setForm((f) => data.some((p) => p.id === f.profile) ? f : { ...f, profile: '' });
    load();
  };
  async function distill(id) {
    setNote('Writing style rules…');
    try {
      const r = await fetch('/api/distill', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      const d = await r.json();
      setNote(r.ok ? 'Style rules updated.' : d.error);
      if (r.ok) loadProfiles();
    } catch { setNote('Could not reach the server. Try again.'); }
  }
  useEffect(() => { loadProfiles(); }, []);
  useEffect(() => {
    const p = profiles.find((p) => !p.rules && !tried.current.has(p.id) && rows.filter((m) => m.style_profile_id === p.id && approved(m)).length >= 10);
    if (p) { tried.current.add(p.id); distill(p.id); }
  }, [rows, profiles]);
  const made = useRef({});
  const landed = useRef(false);
  const notified = useRef(new Set());
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const due = rows.filter((m) => isDue(m, now));
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    for (const m of due) {
      const key = m.id + m.remind_at;
      if (notified.current.has(key)) continue;
      notified.current.add(key);
      try { new Notification('Chativa reminder', { body: `Message to +${m.phone_e164} is due.` }); } catch {}
    }
  }, [rows, now]);
  const raw = form.numbers.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const phones = [...new Set(raw.map((n) => normalize(n, prefs.country)).filter(Boolean))];
  const bad = raw.filter((n) => !normalize(n, prefs.country));
  const field = (k) => ({ value: form[k], 'aria-label': k, onChange: (e) => { started.current ||= Date.now(); setForm({ ...form, [k]: e.target.value }); } });

  async function load() {
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, remind_at, created_at, opened_at, sent_at, compose_duration_ms').order('created_at', { ascending: false });
    if (error) setNote(error.message); else {
      setRows(data);
      if (!landed.current) { landed.current = true; if (!data.length) setTab('Guide'); }
    }
  }

  async function generate() {
    setBusy(true); setNote('');
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, numbers: undefined, phone: phones.length === 1 ? phones[0] : null }) });
      const d = await r.json();
      if (!r.ok) return setNote(d.error);
      setOptions(d.options); pick(d.options[0] || '');
    } catch { setNote('Could not reach the server. Try again.'); }
    finally { setBusy(false); }
  }
  const pick = (t) => { setOriginal(t); setText(t); };

  async function save(status, list = phones) {
    // A message already saved from here is updated, not added again.
    const old = list.map((p) => made.current[p + text]).filter(Boolean);
    const fresh = list.filter((p) => !made.current[p + text]);
    let error;
    if (old.length && status === 'opened') ({ error } = await db().from('messages').update({ status }).in('id', old).in('status', ['draft', 'ready']));
    if (fresh.length && !error) {
      const res = await db().from('messages').insert(fresh.map((p) => ({
        phone_e164: p, prompt_input: form.prompt, incoming_context: form.incoming,
        generated_text: original, final_text: text, status, use_for_training: train, style_profile_id: form.profile || null,
        compose_duration_ms: started.current ? Math.min(Date.now() - started.current, 2000000000) : null }))).select('id, phone_e164');
      error = res.error;
      res.data?.forEach((m) => { made.current[m.phone_e164 + text] = m.id; });
      if (!error) started.current = 0;
    }
    setNote(error ? error.message : status === 'draft' ? 'Draft saved.' : 'Saved as opened. Mark it sent in Drafts.');
    load();
  }
  async function change(id, patch) {
    const q = db().from('messages');
    const { error } = await (patch ? q.update(patch) : q.delete()).eq('id', id);
    if (error) setNote(error.message);
    load();
  }

  return <>
    <div className="banner">Test mode: use made-up names and chats only.</div>
    <div className="shell">
      <aside>
        <h1>Chativa</h1>
        <nav>
          {Object.entries(groups).map(([group, pages]) => [
            <p className="nav-group-label" key={group}>{group}</p>,
            ...pages.map((t) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>{t}{t === 'Reminders' && due.length > 0 && ` (${due.length})`}</button>),
          ])}
          <button onClick={async () => { await db().auth.signOut(); location.assign('/login'); }}>Sign out</button>
        </nav>
      </aside>
    <main>
      <PageHeader page={tab} />
      <p role="status">{note}</p>
      {tab === 'Compose' ? <>
        <p><input placeholder="Phone numbers, separated by commas" {...field('numbers')} /></p>
        <p className="hint">For example 0812-3456-7890. Separate several numbers with commas.</p>
        {bad.length > 0 && <p>Check these numbers: {bad.join(', ')}</p>}
        <p><textarea rows="3" placeholder="What should the message say?" {...field('prompt')} /></p>
        <p><textarea rows="2" placeholder="Replying to (paste their message, optional)" {...field('incoming')} /></p>
        <p className="hint">Paste their message here so the reply answers it.</p>
        <div className="row">
          {Object.entries(choices).map(([k, v]) => <select key={k} {...field(k)}>{v.map((o) => <option key={o}>{o}</option>)}</select>)}
        </div>
        <p><select aria-label="Style profile" value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value, tone: profiles.find((p) => p.id === e.target.value)?.default_tone || prefs.tone })}>
          <option value="">No style profile</option>
          {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></p>
        <button onClick={generate} disabled={busy}>{busy ? 'Writing…' : 'Write 3 options'}</button>
        {options.length > 0 && <>
          <div className="row">{options.map((o, i) => <button key={i} onClick={() => pick(o)}>Option {i + 1}</button>)}</div>
          <div className="bubble">
            <textarea aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="preview">{format(text)}</div>
          </div>
          {phones.map((p) => <Send key={p} phone={p} name={names[p]} text={text} onOpen={() => save('opened', [p])} />)}
          <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> Use for training </label>
          <button disabled={!phones.length} onClick={() => save('draft')}>Save draft</button>
        </>}
      </> : tab === 'Drafts' ? <>
        <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {['all', 'draft', 'ready', 'opened', 'sent', 'archived'].map((s) => <option key={s}>{s}</option>)}
        </select>
        {!rows.some((m) => !m.imported) && <p>No drafts yet. Write a message and save it. <button onClick={() => setTab('Compose')}>Go to Compose</button></p>}
        {rows.filter((m) => !m.imported && (filter === 'all' || m.status === filter)).map((m) => <div className="bubble" key={m.id}>
          <textarea aria-label="Draft message" value={m.final_text} onChange={(e) => setRows(rows.map((r) => r.id === m.id ? { ...r, final_text: e.target.value } : r))} onBlur={() => change(m.id, { final_text: m.final_text })} />
          <Send phone={m.phone_e164} name={names[m.phone_e164]} text={m.final_text} onOpen={() => ['draft', 'ready'].includes(m.status) && change(m.id, { status: 'opened' })} />
          <div className="row">
            <span>Status: {m.status}</span>
            <RemindInput message={m} change={change} />
            <select aria-label="Style profile for this message" value={m.style_profile_id || ''} onChange={(e) => change(m.id, { style_profile_id: e.target.value || null })}>
              <option value="">No style profile</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button onClick={() => change(m.id, { status: 'ready' })}>Mark as ready</button>
            <button onClick={() => change(m.id, { status: 'sent' })}>Mark as sent</button>
            <button onClick={() => change(m.id, { status: 'archived' })}>Archive</button>
            <button onClick={() => confirm('Delete this message?') && change(m.id)}>Delete</button>
            <label><input type="checkbox" style={{ width: 'auto' }} checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} /> Use for training</label>
          </div>
        </div>)}
      </> : tab === 'Contacts' ? <Contacts contacts={contacts} messages={rows} country={prefs.country} reload={loadContacts} say={setNote} go={setTab} />
      : tab === 'Settings' ? <Settings key={JSON.stringify(prefs)} values={prefs} choices={choices} onSaved={apply} say={setNote} />
      : tab === 'Style Profiles' ? <Profiles profiles={profiles} messages={rows} tones={choices.tone} go={setTab} reload={loadProfiles} distill={distill} say={setNote} />
      : tab === 'Training Data' ? <Training go={setTab} messages={rows} profiles={profiles} change={change} reload={load} say={setNote} />
      : tab === 'Batch' ? <Batch prefs={prefs} profiles={profiles} names={names} Send={Send} reload={load} say={setNote} />
      : tab === 'Reminders' ? <Reminders go={setTab} messages={rows} names={names} change={change} Send={Send} say={setNote} />
      : tab === 'Guide' ? <Guide go={setTab} />
      : <Overview messages={rows} go={setTab} />}
    </main>
    </div>
  </>;
}
