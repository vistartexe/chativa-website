'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { normalize, waLink, isLong, approved } from '../lib/wa';
import { notifyOn } from '../lib/prefs';
import PhoneInput from './PhoneInput';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training from './Training';
import Direct from './Direct';
import GatewayStatus from './GatewayStatus';
import Batch from './Batch';
import Overview from './Overview';
import Guide from './Guide';
import PageHeader from './PageHeader';
import Reminders, { RemindInput } from './Reminders';
import { isDue } from '../lib/stats';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

const choices = {
  tone: ['Friendly', 'Casual', 'Professional', 'Persuasive'],
  language: ['Indonesian', 'English'],
  length: ['Short', 'Medium', 'Long'],
  emoji: ['A few', 'None', 'Many'],
};
const groups = {
  start: ['Guide', 'Overview'],
  write: ['Compose', 'Batch', 'Drafts', 'Reminders'],
  teach: ['Contacts', 'Style Profiles', 'Training Data'],
  prefs: ['Settings'],
};
const format = (t) => t.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((s, i) => {
  if (i % 2 === 0) return s;
  const Tag = { '*': 'b', _: 'i', '~': 's' }[s[0]];
  return <Tag key={i}>{s.slice(1, -1)}</Tag>;
});

function Send({ phone, name, text, onOpen, direct }) {
  const { t } = usePrefs();
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const link = waLink(phone, text);
  useEffect(() => setQr(''), [link]);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setNote('send.copied');
    window.open(`https://wa.me/${phone}`);
    onOpen?.();
  };
  return <div className="row">
    <span>{name} +{phone}</span>
    <Direct schedule={!!direct?.schedule} {...direct} body={{ ...direct?.body, phone, text }} />
    {isLong(text)
      ? <button onClick={copy}>{t('send.copy')}</button>
      : <a className="btn" href={link} target="_blank" rel="noreferrer" onClick={onOpen}>{t('send.open')}</a>}
    {!isLong(text) && <button onClick={async () => setQr(await QRCode.toDataURL(link))}>{t('send.qr')}</button>}
    <span role="status">{note && t(note)}</span>
    {qr && <div className="send-qr"><div className="qr-wrap"><img src={qr} alt={t('send.qrAlt')} /></div></div>}
  </div>;
}

export default function Dashboard() {
  const { t, rail, setRail } = usePrefs();
  const collapsed = rail === 'collapsed';
  const [email, setEmail] = useState('');
  useEffect(() => { db().auth.getUser().then(({ data }) => setEmail(data.user?.email || '')); }, []);
  const [tab, setTab] = useState('Compose');
  const [form, setForm] = useState({ numbers: '', profile: '', prompt: '', incoming: '', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
  const [options, setOptions] = useState([]);
  const [selectedOption, setSelectedOption] = useState(0);
  const [country, setCountry] = useState('');
  const [original, setOriginal] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('all');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 5000);
    return () => clearTimeout(timer);
  }, [note]);
  const [busy, setBusy] = useState(false);
  const [train, setTrain] = useState(true);
  const [contacts, setContacts] = useState([]);
  const [prefs, setPrefs] = useState({ country: 'ID', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
  const started = useRef(0);
  const names = Object.fromEntries(contacts.map((c) => [c.phone_e164, c.display_name]));
  const apply = ({ user_id, ...p }) => { setPrefs(p); setCountry(''); const { country, ...rest } = p; setForm((f) => ({ ...f, ...rest })); };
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
    setNote('note.writingRules');
    try {
      const r = await fetch('/api/distill', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      const d = await r.json();
      setNote(r.ok ? 'note.rulesUpdated' : d.error);
      if (r.ok) loadProfiles();
    } catch { setNote('common.noServer'); }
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
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && document.activeElement?.tagName !== 'TEXTAREA') load();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const due = rows.filter((m) => isDue(m, now));
  useEffect(() => {
    if (!notifyOn()) return;
    for (const m of due) {
      const key = m.id + m.remind_at;
      if (notified.current.has(key)) continue;
      notified.current.add(key);
      try { new Notification(t('notify.title'), { body: t('notify.body', { phone: m.phone_e164 }) }); } catch {}
    }
  }, [rows, now]);
  const raw = form.numbers.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const dial = country || prefs.country;
  const phones = [...new Set(raw.map((n) => normalize(n, dial)).filter(Boolean))];
  const bad = raw.filter((n) => !normalize(n, dial));
  const field = (k, label) => ({ value: form[k], 'aria-label': label, onChange: (e) => { started.current ||= Date.now(); setForm({ ...form, [k]: e.target.value }); } });

  async function load() {
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, remind_at, created_at, opened_at, sent_at, compose_duration_ms, scheduled_at, wa_message_id, send_error').order('created_at', { ascending: false });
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
      setOptions(d.options); setSelectedOption(0); pick(d.options[0] || '');
    } catch { setNote('common.noServer'); }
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
    setNote(error ? error.message : status === 'draft' ? 'note.draftSaved' : 'note.savedOpened');
    load();
  }
  async function change(id, patch) {
    const q = db().from('messages');
    const { error } = await (patch ? q.update(patch) : q.delete()).eq('id', id);
    if (error) setNote(error.message);
    load();
  }

  return <>
    <div className="shell">
      <aside id="sidebar">
        <div className="side-head">
          <div className="brand">
            <div className="brand-row">
              <img src="/chativa.png" alt="Chativa" className="brand-logo" />
              <h1>Chativa</h1>
            </div>
            <p className="email" title={email}>{email}</p>
          </div>
          <button type="button" className="icon-btn rail-toggle" aria-controls="sidebar" aria-expanded={!collapsed}
            aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')} title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            onClick={() => setRail(collapsed ? 'open' : 'collapsed')}>
            <Icon name="chevron" />
            <span className="rail-toggle-avatar"><img src="/chativa.png" alt="Chativa" className="brand-logo-collapsed" title={email} /></span>
          </button>
        </div>
        <nav aria-label={t('nav.main')}>
          {Object.entries(groups).map(([group, pages]) => <Fragment key={group}>
            <p className="nav-group-label"><span className="label">{t(`group.${group}`)}</span></p>
            {pages.map((p) => {
              const count = p === 'Reminders' ? due.length : 0;
              const label = t(`page.${p}`) + (count ? ` (${count})` : '');
              return <button key={p} className="nav-item" title={collapsed ? label : undefined} aria-current={tab === p ? 'page' : undefined} onClick={() => setTab(p)}>
                <Icon name={p} /><span className="label">{label}</span>{count > 0 && <span className="badge" />}
              </button>;
            })}
          </Fragment>)}
          <button className="nav-item" title={collapsed ? t('nav.signOut') : undefined} onClick={async () => { await db().auth.signOut(); location.assign('/login'); }}>
            <Icon name="signOut" /><span className="label">{t('nav.signOut')}</span>
          </button>
        </nav>
        <GatewayStatus />
      </aside>
    <main tabIndex={-1}>
      <PageHeader key={tab} page={tab} />
      <div role="status" aria-live="polite">{note && <div className="toast">{t(...[].concat(note))}</div>}</div>
      {tab === 'Compose' ? <>
        <PhoneInput country={dial} onCountry={setCountry} placeholder={t('compose.numbers')} {...field('numbers', t('compose.numbers'))} />
        <p className="hint">{t('compose.numbersHint')}</p>
        {bad.length > 0 && <p>{t('compose.badNumbers', { list: bad.join(', ') })}</p>}
        <p><textarea rows="3" placeholder={t('common.goal')} {...field('prompt', t('common.goal'))} /></p>
        <p><textarea rows="2" placeholder={t('compose.incoming')} {...field('incoming', t('compose.incoming'))} /></p>
        <p className="hint">{t('compose.incomingHint')}</p>
        <div className="row">
          {Object.entries(choices).map(([k, v]) => <label className="field-label" key={k}>{t(`choice.${k}`)}
            <select {...field(k, t(`choice.${k}`))}>{v.map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>)}</select>
          </label>)}
        </div>
        <p><label className="field-label">{t('common.styleProfile')}
          <select value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value, tone: profiles.find((p) => p.id === e.target.value)?.default_tone || prefs.tone })}>
            <option value="">{t('common.noProfile')}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label></p>
        <button onClick={generate} disabled={busy}>{t(busy ? 'common.writing' : 'compose.write')}</button>
        {options.length > 0 && <>
          <div className="segmented options-slider" style={{ '--count': options.length, '--active': selectedOption }}>
            {options.map((o, i) => <button key={i} type="button" aria-pressed={selectedOption === i} onClick={() => { setSelectedOption(i); pick(o); }}>{t('compose.option', { n: i + 1 })}</button>)}
          </div>
          <div className="bubble-rows">
            <span className="bubble-label">{t('common.edit')}</span>
            <span className="bubble-label">{t('compose.preview')}</span>
            <div className="bubble">
              <textarea aria-label={t('compose.message')} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="preview">{format(text)}</div>
            </div>
          </div>
          {phones.map((p) => <Send key={p} phone={p} name={names[p]} text={text} onOpen={() => save('opened', [p])}
            direct={{ schedule: true, body: { messageId: made.current[p + text], phone: p, text, prompt_input: form.prompt, incoming_context: form.incoming, generated_text: original, use_for_training: train, style_profile_id: form.profile || null },
              onDone: (id) => { made.current[p + text] = id; load(); } }} />)}
          <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> {t('common.useForTraining')} </label>
          <button disabled={!phones.length} onClick={() => save('draft')}>{t('common.save')}</button>
        </>}
      </> : tab === 'Drafts' ? <>
        <select aria-label={t('drafts.filter')} value={filter} onChange={(e) => setFilter(e.target.value)}>
          {['all', 'draft', 'ready', 'scheduled', 'opened', 'sent', 'failed', 'archived'].map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
        {!rows.some((m) => !m.imported) && <p>{t('drafts.empty')} <button className="inline-action" onClick={() => setTab('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
        {rows.filter((m) => !m.imported && (filter === 'all' || m.status === filter)).map((m) => <div className="draft-card" key={m.id}>
          <div className="bubble">
            <textarea aria-label={t('drafts.message')} value={m.final_text} onChange={(e) => setRows(rows.map((r) => r.id === m.id ? { ...r, final_text: e.target.value } : r))} onBlur={() => change(m.id, { final_text: m.final_text })} />
          </div>
          <Send phone={m.phone_e164} name={names[m.phone_e164]} text={m.final_text} onOpen={() => ['draft', 'ready'].includes(m.status) && change(m.id, { status: 'opened' })}
            direct={{ schedule: true, body: { messageId: m.id, text: m.final_text }, status: m.status, at: m.scheduled_at, error: m.send_error, onDone: load }} />
          <div className="row">
            <span className="draft-status">{t('drafts.statusLabel')} <b>{t(`status.${m.status}`)}</b></span>
            <button onClick={() => change(m.id, { status: 'ready' })}>{t('drafts.markReady')}</button>
            <button onClick={() => change(m.id, { status: 'sent' })}>{t('common.markSent')}</button>
            <RemindInput message={m} change={change} />
            <label className="field-label">{t('common.styleProfile')}
              <select aria-label={t('drafts.profileFor')} value={m.style_profile_id || ''} onChange={(e) => change(m.id, { style_profile_id: e.target.value || null })}>
                <option value="">{t('common.noProfile')}</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <button onClick={() => change(m.id, { status: 'archived' })}>{t('drafts.archive')}</button>
            <button onClick={() => confirm(t('drafts.confirmDelete')) && change(m.id)}>{t('common.delete')}</button>
            <label><input type="checkbox" style={{ width: 'auto' }} checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} /> {t('common.useForTraining')}</label>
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
