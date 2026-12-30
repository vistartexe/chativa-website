'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { normalize, waLink, isLong, approved, getPhoneFormatExamples } from '../lib/wa';
import { notifyOn } from '../lib/prefs';
import PhoneInput from './PhoneInput';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training from './Training';
import Direct from './Direct';
import GatewayStatus from './GatewayStatus';
import { parseCsv, parseVariableList, placeholders, buildCsvTemplate, recipients, fill, MAX_ROWS } from '../lib/batch';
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
  write: ['Compose', 'Drafts', 'Reminders'],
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
  const [editedOptions, setEditedOptions] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const original = options[activeIdx] ?? '';
  const text = editedOptions[activeIdx] ?? '';
  const [useVariables, setUseVariables] = useState(false);
  const [useCsv, setUseCsv] = useState(false);
  const [variablesInput, setVariablesInput] = useState('');
  const [csv, setCsv] = useState(null);
  const csvInput = useRef(null);
  const [saving, setSaving] = useState(false);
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
  const [composeCountry, setComposeCountry] = useState(prefs.country);
  useEffect(() => setComposeCountry(prefs.country), [prefs.country]);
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
  const phones = [...new Set(raw.map((n) => normalize(n, composeCountry)).filter(Boolean))];
  const bad = raw.filter((n) => !normalize(n, composeCountry));
  const variables = useVariables ? parseVariableList(variablesInput) : [];
  const csvRows = (useCsv && csv?.rows) || [];
  const csvActive = csvRows.length > 0;
  const people = recipients(csvRows, text, composeCountry, names);
  const validPeople = people.filter((r) => !r.problem);
  const noColumn = csvActive ? [...new Set([...variables.map((v) => v.toLowerCase()), ...placeholders(text)])].filter((v) => !(v in csvRows[0])) : [];
  const unfilled = csvActive ? [] : placeholders(text);
  const targets = csvActive
    ? validPeople.map((r) => ({ phone: r.phone, text: r.text, generated: fill(original, r.data).text }))
    : phones.map((phone) => ({ phone, text, generated: original }));
  const field = (k, label) => ({ value: form[k], 'aria-label': label, onChange: (e) => { started.current ||= Date.now(); setForm({ ...form, [k]: e.target.value }); } });

  async function load() {
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, remind_at, created_at, opened_at, sent_at, compose_duration_ms, scheduled_at, wa_message_id, send_error').order('created_at', { ascending: false });
    if (error) setNote(error.message); else {
      setRows(data);
      if (!landed.current) { landed.current = true; if (!data.length) setTab('Guide'); }
    }
  }

  async function generate() {
    setOptions([]); setEditedOptions([]); setActiveIdx(0); made.current = {};
    setBusy(true); setNote('');
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, numbers: undefined, phone: !csvActive && phones.length === 1 ? phones[0] : null, variables: variables.length ? variables : undefined }) });
      const d = await r.json();
      if (!r.ok) return setNote(d.error);
      setOptions(d.options); setEditedOptions(d.options);
    } catch { setNote('common.noServer'); }
    finally { setBusy(false); }
  }
  const updateActiveText = (value) => setEditedOptions((prev) => prev.map((item, i) => (i === activeIdx ? value : item)));
  const resetActiveOption = () => updateActiveText(original);

  function clearCsv() {
    setCsv(null);
    if (csvInput.current) csvInput.current.value = '';
  }
  const toggleVariables = () => {
    if (useVariables) { setUseCsv(false); clearCsv(); }
    setUseVariables(!useVariables);
  };
  const toggleCsv = () => {
    if (useCsv) clearCsv();
    setUseCsv(!useCsv);
  };
  async function loadCsv(file) {
    if (!file) return;
    started.current ||= Date.now();
    const rows = parseCsv(await file.text());
    setCsv({ name: file.name, rows });
    const headers = Object.keys(rows[0] || {}).filter((k) => k !== 'phone');
    setVariablesInput((v) => v.trim() ? v : headers.map((h) => `{{${h}}}`).join(', '));
  }
  function downloadTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buildCsvTemplate(variables, composeCountry)], { type: 'text/csv' }));
    a.download = 'chativa-batch-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  async function save() {
    // A message already saved from here is not added again.
    const fresh = targets.filter((x) => !made.current[x.phone + x.text]);
    if (!fresh.length) return setNote('note.already');
    setSaving(true);
    const { data, error } = await db().from('messages').insert(fresh.map((x) => ({
      phone_e164: x.phone, prompt_input: form.prompt, incoming_context: form.incoming,
      generated_text: x.generated, final_text: x.text, status: 'draft', use_for_training: train, style_profile_id: form.profile || null,
      compose_duration_ms: started.current ? Math.min(Date.now() - started.current, 2000000000) : null }))).select('id, phone_e164, final_text');
    data?.forEach((m) => { made.current[m.phone_e164 + m.final_text] = m.id; });
    if (!error) started.current = 0;
    setSaving(false);
    setNote(error ? error.message : fresh.length === 1 ? 'note.draftSaved' : ['note.draftsSaved', { n: fresh.length }]);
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
    <main tabIndex={-1} className={tab === 'Compose' ? 'is-compose' : undefined}>
      <PageHeader key={tab} page={tab} />
      <div role="status" aria-live="polite">{note && <div className="toast">{t(...[].concat(note))}</div>}</div>
      {tab === 'Compose' ? <>
        <div className="compose-switches">
          <button type="button" className="compose-switch" aria-pressed={useVariables} onClick={toggleVariables}>{t('compose.insertVariable')}</button>
          <button type="button" className="compose-switch" aria-pressed={useCsv} disabled={!useVariables} aria-disabled={!useVariables} onClick={toggleCsv}>{t('compose.uploadCsv')}</button>
        </div>
        {useVariables && useCsv && <>
          <div className="row">
            <input ref={csvInput} className="file-input" type="file" accept=".csv,text/csv" aria-label={t('compose.csvFile')} onChange={(e) => loadCsv(e.target.files[0])} />
            <button type="button" onClick={downloadTemplate}>{t('compose.downloadTemplate')}</button>
          </div>
          {csv && <div role="status">
            <div className="row">
              <span>{csvActive ? t('compose.csvSummary', { file: csv.name, n: validPeople.length }) : t('compose.csvEmpty')}</span>
              <button type="button" className="compose-quiet" onClick={clearCsv}>{t('compose.clearCsv')}</button>
            </div>
            {csvActive && !('phone' in csvRows[0]) && <p className="compose-warn">{t('compose.needPhone')}</p>}
            {csvRows.length > MAX_ROWS && <p className="compose-warn">{t('compose.csvLimit', { n: csvRows.length })}</p>}
            {noColumn.length > 0 && <p className="compose-warn">{t('compose.missingColumns', { list: noColumn.map((v) => `{{${v}}}`).join(', ') })}</p>}
            {people.filter((r) => r.problem).map((r) => <p className="compose-warn" key={r.line}>{t('compose.row', { n: r.line, problem: t(`compose.${r.problem}`, { fields: r.missing.join(', ') }) })}</p>)}
          </div>}
          <div className="compose-or-divider"><span>{t('common.or')}</span></div>
        </>}
        <PhoneInput country={composeCountry} onCountryChange={setComposeCountry} disabled={csvActive} placeholder={t('compose.numbers')} {...field('numbers', t('compose.numbers'))} />
        <p className="hint">{csvActive ? t('compose.csvWins') : t('compose.numbersHint', getPhoneFormatExamples(composeCountry))}</p>
        {!csvActive && bad.length > 0 && <p>{t('compose.badNumbers', { list: bad.join(', ') })}</p>}
        <p><textarea rows="3" placeholder={t('common.goal')} {...field('prompt', t('common.goal'))} /></p>
        {useVariables && <p><input aria-label={t('compose.variables')} title={t('compose.variables')} placeholder="{{name}}, {{company}}" value={variablesInput} onChange={(e) => setVariablesInput(e.target.value)} /></p>}
        <p><textarea rows="2" placeholder={t('compose.incoming')} {...field('incoming', t('compose.incoming'))} /></p>
        <p className="hint">{t('compose.incomingHint')}</p>
        <div className="compose-controls-row">
          {['language', 'tone', 'length', 'emoji'].map((k) => <label className="compose-control" key={k}>{t(`choice.${k}`)}
            <select {...field(k, t(`choice.${k}`))}>{choices[k].map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>)}</select>
          </label>)}
          <label className="compose-control">{t('common.styleProfile')}
            <select value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value, tone: profiles.find((p) => p.id === e.target.value)?.default_tone || prefs.tone })}>
              <option value="">{t('common.noProfile')}</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <button type="button" className="compose-generate-btn" onClick={generate} disabled={busy}>{t(busy ? 'common.writing' : 'compose.write')}</button>
        {options.length > 0 && <>
          <div className="segmented options-slider" style={{ '--count': options.length, '--active': activeIdx }}>
            {options.map((o, i) => <button key={i} type="button" aria-pressed={activeIdx === i} onClick={() => setActiveIdx(i)}>{t('compose.option', { n: i + 1 })}</button>)}
          </div>
          <div className="compose-compare-grid">
            <span className="compose-compare-label">{t('common.edit')}</span>
            <div className="compose-edit-wrap">
              <div className="compose-edit-head">
                <button type="button" className="compose-quiet" disabled={text === original} onClick={resetActiveOption}>{t('compose.reset')}</button>
              </div>
              <textarea aria-label={t('compose.message')} value={text} onChange={(e) => updateActiveText(e.target.value)} />
            </div>
            <span className="compose-compare-label">{t('compose.preview')}</span>
            <div className="bubble"><div className="preview">{format(text)}</div></div>
          </div>
          {unfilled.length > 0 && <p className="compose-warn">{t('compose.unfilled', { list: unfilled.map((v) => `{{${v}}}`).join(', ') })}</p>}
          <div className="compose-save-row">
            <button type="button" disabled={saving || !targets.length || !text.trim()} onClick={save}>{t('common.save')}</button>
            <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> {t('common.useForTraining')}</label>
          </div>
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
      : tab === 'Reminders' ? <Reminders go={setTab} messages={rows} names={names} change={change} Send={Send} say={setNote} />
      : tab === 'Guide' ? <Guide go={setTab} />
      : <Overview messages={rows} go={setTab} />}
    </main>
    </div>
  </>;
}
