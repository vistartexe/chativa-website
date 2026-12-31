'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { normalize, waLink, isLong, approved, formatContact, getPhoneFormatExamples } from '../lib/wa';
import PhoneInput from './PhoneInput';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training from './Training';
import Direct from './Direct';
import GatewayStatus from './GatewayStatus';
import { parseCsv, headerVariables, placeholders, buildCsvTemplate, recipients, fill, MAX_ROWS } from '../lib/batch';
import Overview from './Overview';
import Guide from './Guide';
import PageHeader from './PageHeader';
import { formatDate, formatTime } from '../lib/date';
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
  write: ['Compose', 'Drafts'],
  teach: ['Contacts', 'Style Profiles', 'Training Data'],
  prefs: ['Settings'],
};
const format = (t) => t.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((s, i) => {
  if (i % 2 === 0) return s;
  const Tag = { '*': 'b', _: 'i', '~': 's' }[s[0]];
  const marks = s.startsWith('**') ? 2 : 1;
  return <Tag key={i}>{s.slice(marks, -marks)}</Tag>;
});

function ResetButton({ onReset, disabled }) {
  const { t } = usePrefs();
  const [turns, setTurns] = useState(0);
  return <button type="button" className="icon-reset-btn" aria-label={t('common.reset')} title={t('common.reset')} disabled={disabled}
    onClick={() => { setTurns(turns + 1); onReset(); }}>
    <span key={turns} className={turns ? 'spin' : undefined}><Icon name="reset" /></span>
  </button>;
}

function Toggle({ label, on, disabled, onToggle }) {
  return <label className={disabled ? 'toggle-row is-disabled' : 'toggle-row'}>
    <button type="button" role="switch" aria-checked={on} className="switch" disabled={disabled} onClick={onToggle} />
    <span>{label}</span>
  </label>;
}

function Send({ phone, text, onOpen, direct, extra, say }) {
  const { t } = usePrefs();
  const [qr, setQr] = useState('');
  const link = waLink(phone, text);
  useEffect(() => setQr(''), [link]);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    say?.('send.copied');
    window.open(`https://wa.me/${phone}`);
    onOpen?.();
  };
  return <div className="row">
    <Direct say={say} schedule={!!direct?.schedule} {...direct} body={{ ...direct?.body, phone, text }} />
    {isLong(text)
      ? <button onClick={copy}>{t('send.copy')}</button>
      : <a className="btn" href={link} target="_blank" rel="noreferrer" onClick={onOpen}>{t('send.open')}</a>}
    {!isLong(text) && <><span className="send-or">{t('common.or')}</span><button onClick={async () => setQr(await QRCode.toDataURL(link))}>{t('send.qr')}</button></>}
    {extra}
    {qr && <div className="send-qr"><div className="qr-wrap"><img src={qr} alt={t('send.qrAlt')} /></div></div>}
  </div>;
}

function DraftModal({ message: m, name, profiles, change, edit, reload, onClose, say }) {
  const { t } = usePrefs();
  const saved = useRef(m.final_text);
  // Saved on blur and again on close, because closing with Escape never blurs the field.
  const commit = () => {
    if (m.final_text === saved.current) return;
    saved.current = m.final_text;
    change(m.id, { final_text: m.final_text });
  };
  const close = () => { commit(); onClose(); };
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="draft-title">
      <div className="modal-head">
        <h3 id="draft-title">{m.imported ? t('training.saved') : formatContact(name, m.phone_e164)}</h3>
        <b className={`status-pill is-${m.status}`}>{t(`status.${m.status}`)}</b>
        <button type="button" className="modal-close" autoFocus aria-label={t('common.close')} title={t('common.close')} onClick={close}>×</button>
      </div>
      <span className="field-head">{t('common.edit')}</span>
      <div className="compose-edit-wrap">
        <textarea aria-label={t('drafts.message')} value={m.final_text} onChange={(e) => edit(m.id, e.target.value)} onBlur={commit} />
      </div>
      <span className="field-head">{t('compose.preview')}</span>
      <div className="bubble"><div className="preview">{format(m.final_text)}</div></div>
      {!m.imported && <Send say={say} phone={m.phone_e164} text={m.final_text}
        extra={<><span className="action-sep" /><button onClick={() => change(m.id, { status: 'sent' })}>{t('common.markSent')}</button></>}
        direct={{ schedule: true, body: { messageId: m.id, text: m.final_text }, status: m.status, at: m.scheduled_at, error: m.send_error, onDone: reload }} />}
      <div className="row">
        <label className="field-label">{t('common.styleProfile')}
          <select aria-label={t('drafts.profileFor')} value={m.style_profile_id || ''} onChange={(e) => change(m.id, { style_profile_id: e.target.value || null })}>
            <option value="">{t('common.noProfile')}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} /> {t('common.useForTraining')}</label>
      </div>
      <div className="row modal-danger">
        <button onClick={async () => { if (confirm(t('drafts.confirmDelete')) && await change(m.id)) onClose(); }}>{t('common.delete')}</button>
      </div>
    </div>
  </div>;
}

export default function Dashboard() {
  const { t, lang, rail, setRail } = usePrefs();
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
  const [fileName, setFileName] = useState('');
  const csvInput = useRef(null);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('all');
  const [phoneFilter, setPhoneFilter] = useState('all');
  const [profileFilter, setProfileFilter] = useState('all');
  const [sort, setSort] = useState('desc');
  const [activeDraftId, setActiveDraftId] = useState(null);
  const opener = useRef(null);
  useEffect(() => { if (!activeDraftId) opener.current?.focus(); }, [activeDraftId]);
  const [toast, setToast] = useState(null);
  const [logs, setLogs] = useState([]);
  const seq = useRef(0);
  const log = (msg, level) => {
    const id = ++seq.current;
    setLogs((l) => [{ id, time: Date.now(), level, msg }, ...l].slice(0, 200));
    return id;
  };
  const setNote = (msg) => {
    if (!msg) return setToast(null);
    const level = / |noServer|bad|invalid|fail|need|duplicate|blocked|wait|already|nothing/i.test([].concat(msg)[0]) ? 'error' : 'success';
    setToast({ id: log(msg, level), msg, level });
  };
  useEffect(() => {
    if (!toast?.id) return;
    const out = setTimeout(() => setToast((x) => x && { ...x, exiting: true }), 4750);
    const end = setTimeout(() => setToast(null), 5000);
    return () => { clearTimeout(out); clearTimeout(end); };
  }, [toast?.id]);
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
  const raw = form.numbers.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const phones = [...new Set(raw.map((n) => normalize(n, composeCountry)).filter(Boolean))];
  const bad = raw.filter((n) => !normalize(n, composeCountry));
  const variables = useVariables ? headerVariables(variablesInput) : [];
  const table = useVariables ? parseCsv(variablesInput) : [];
  const tableActive = table.length > 0;
  const people = recipients(table, text, composeCountry, names);
  const validPeople = people.filter((r) => !r.problem);
  const noColumn = tableActive ? placeholders(text).filter((v) => !(v in table[0])) : [];
  const unfilled = tableActive ? [] : placeholders(text);
  const targets = tableActive
    ? validPeople.map((r) => ({ phone: r.phone, text: r.text, generated: fill(original, r.data).text }))
    : phones.map((phone) => ({ phone, text, generated: original }));
  const profile = profiles.find((p) => p.id === form.profile);
  const tone = profile?.default_tone || form.tone;
  const setField = (k, value) => setForm((f) => ({ ...f, [k]: value }));
  const field = (k, label) => ({ id: `compose-${k}`, value: form[k], 'aria-label': label, onChange: (e) => { started.current ||= Date.now(); setForm({ ...form, [k]: e.target.value }); } });

  async function load() {
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, created_at, opened_at, sent_at, compose_duration_ms, scheduled_at, wa_message_id, send_error').order('created_at', { ascending: false });
    if (error) setNote(error.message); else {
      setRows(data);
      if (!landed.current) { landed.current = true; if (!data.length) setTab('Guide'); }
    }
  }

  async function generate() {
    warnings.forEach((w) => log(w, 'error'));
    setOptions([]); setEditedOptions([]); setActiveIdx(0); made.current = {};
    setBusy(true); setNote('');
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, tone, numbers: undefined, phone: !tableActive && phones.length === 1 ? phones[0] : null, variables: variables.length ? variables : undefined }) });
      const d = await r.json();
      if (!r.ok) return setNote(d.error);
      setOptions(d.options); setEditedOptions(d.options);
    } catch { setNote('common.noServer'); }
    finally { setBusy(false); }
  }
  const updateActiveText = (value) => setEditedOptions((prev) => prev.map((item, i) => (i === activeIdx ? value : item)));
  const resetActiveOption = () => updateActiveText(original);

  function resetFile() {
    setFileName('');
    if (csvInput.current) csvInput.current.value = '';
  }
  const toggleVariables = () => {
    if (useVariables) { setUseCsv(false); resetFile(); }
    setUseVariables(!useVariables);
  };
  const toggleCsv = () => {
    if (useCsv) resetFile();
    setUseCsv(!useCsv);
  };
  async function loadCsv(file) {
    if (!file) return;
    started.current ||= Date.now();
    setVariablesInput((await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
    setFileName(file.name);
  }
  const clearCsv = () => { setVariablesInput(''); resetFile(); };
  function downloadTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buildCsvTemplate(variables, composeCountry)], { type: 'text/csv' }));
    a.download = 'chativa-batch-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  async function save() {
    warnings.forEach((w) => log(w, 'error'));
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
    return !error;
  }
  const editRow = (id, final_text) => setRows((list) => list.map((r) => r.id === id ? { ...r, final_text } : r));
  const own = rows.filter((m) => !m.imported);
  const numbers = [...new Set(own.map((m) => m.phone_e164))];
  // A filter whose number or profile has since gone falls back to All.
  const byPhone = numbers.includes(phoneFilter) ? phoneFilter : 'all';
  const byProfile = profiles.some((p) => p.id === profileFilter) ? profileFilter : 'all';
  const shown = own.filter((m) => (filter === 'all' || m.status === filter)
    && (byPhone === 'all' || m.phone_e164 === byPhone)
    && (byProfile === 'all' || m.style_profile_id === byProfile));
  const activeDraft = rows.find((m) => m.id === activeDraftId);

  const list = (v) => v.map((x) => `{{${x}}}`).join(', ');
  const warnings = [
    !tableActive && bad.length > 0 && t('compose.badNumbers', { list: bad.join(', ') }),
    useVariables && (variablesInput.trim() || fileName) && !tableActive && t('compose.csvEmpty'),
    tableActive && !('phone' in table[0]) && t('compose.needPhone'),
    table.length > MAX_ROWS && t('compose.csvLimit', { n: table.length }),
    noColumn.length > 0 && t('compose.missingColumns', { list: list(noColumn) }),
    ...(tableActive ? people.filter((r) => r.problem).map((r) => t('compose.row', { n: r.line, problem: t(`compose.${r.problem}`, { fields: r.missing.join(', ') }) })) : []),
    options.length > 0 && unfilled.length > 0 && t('compose.unfilled', { list: list(unfilled) }),
  ].filter(Boolean);
  const warnBox = warnings.length > 0 && <div className="compose-warnings">{warnings.map((w, i) => <p key={i}>{w}</p>)}</div>;
  const day = (m) => formatDate(m.created_at, lang);
  const ordered = sort === 'desc' ? shown : [...shown].reverse();

  return <>
    <div role="status" aria-live="polite">{toast && <div key={toast.id} className={`toast is-${toast.level}${toast.exiting ? ' is-exiting' : ''}`}>{t(...[].concat(toast.msg))}</div>}</div>
    <div className="shell" inert={!!activeDraft}>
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
        <GatewayStatus />
        <nav aria-label={t('nav.main')}>
          {Object.entries(groups).map(([group, pages]) => <Fragment key={group}>
            <p className="nav-group-label"><span className="label">{t(`group.${group}`)}</span></p>
            {pages.map((p) => <button key={p} className="nav-item" title={collapsed ? t(`page.${p}`) : undefined} aria-current={tab === p ? 'page' : undefined} onClick={() => setTab(p)}>
              <Icon name={p} /><span className="label">{t(`page.${p}`)}</span>
            </button>)}
          </Fragment>)}
          <button className="nav-item" title={collapsed ? t('nav.signOut') : undefined} onClick={async () => { await db().auth.signOut(); location.assign('/login'); }}>
            <Icon name="signOut" /><span className="label">{t('nav.signOut')}</span>
          </button>
        </nav>
      </aside>
    <main tabIndex={-1} className={tab === 'Compose' || tab === 'Drafts' ? 'is-compose' : undefined}>
      <PageHeader key={tab} page={tab} />
      {tab === 'Compose' ? <>
        <div className="compose-switches">
          <Toggle label={t('compose.insertVariable')} on={useVariables} onToggle={toggleVariables} />
          <Toggle label={t('compose.uploadCsv')} on={useCsv} disabled={!useVariables} onToggle={toggleCsv} />
        </div>
        <div className="field-head">
          <label htmlFor="compose-numbers">{t('compose.numbersLabel')}</label>
          <ResetButton disabled={!form.numbers} onReset={() => setField('numbers', '')} />
        </div>
        <PhoneInput country={composeCountry} onCountryChange={setComposeCountry} disabled={tableActive} placeholder={t('compose.numbers')} {...field('numbers', t('compose.numbers'))} />
        <p className="hint">{tableActive ? t('compose.csvWins') : t('compose.numbersHint', getPhoneFormatExamples(composeCountry))}</p>
        {useVariables && useCsv && <>
          <div className="compose-or-divider"><span>{t('common.or')}</span></div>
          <div className="field-head">
            <label htmlFor="compose-csv">{t('compose.uploadCsvTitle')}</label>
            <ResetButton disabled={!fileName} onReset={clearCsv} />
          </div>
          <div className="compose-csv-row">
            <input id="compose-csv" ref={csvInput} className="file-input" type="file" accept=".csv,text/csv" aria-label={t('compose.csvFile')} onChange={(e) => loadCsv(e.target.files[0])} />
            <button type="button" onClick={downloadTemplate}>{t('compose.downloadTemplate')}</button>
          </div>
          <p className="hint">{t('compose.uploadCsvNote')}</p>
        </>}
        <div className="field-head">
          <label htmlFor="compose-prompt">{t('common.goal')}</label>
          <ResetButton disabled={!form.prompt} onReset={() => setField('prompt', '')} />
        </div>
        <p><textarea rows="3" {...field('prompt', t('common.goal'))} /></p>
        {useVariables && <>
          <div className="field-head">
            <label htmlFor="compose-variables">{t('compose.variables')}</label>
            <ResetButton disabled={!variablesInput && !fileName} onReset={() => { setVariablesInput(''); resetFile(); }} />
          </div>
          <p><textarea id="compose-variables" rows="5" spellCheck="false" placeholder={'phone,name,company\n0812-3456-7890,Sari,Toko Maju'} value={variablesInput}
            onChange={(e) => { started.current ||= Date.now(); setVariablesInput(e.target.value); }} /></p>
          <p className="hint">{t('compose.variablesHint')}{useCsv && ` ${t('compose.variablesCsvHint')}`}</p>
          {(variablesInput.trim() || fileName) && <div role="status">
            <p className="hint">{tableActive ? t('compose.csvSummary', { n: validPeople.length }) : t('compose.csvEmpty')}</p>
          </div>}
        </>}
        <div className="field-head">
          <label htmlFor="compose-incoming">{t('compose.incoming')}</label>
          <ResetButton disabled={!form.incoming} onReset={() => setField('incoming', '')} />
        </div>
        <p><textarea rows="2" {...field('incoming', t('compose.incoming'))} /></p>
        <div className="compose-controls-row">
          {['tone', 'language', 'length', 'emoji'].map((k) => {
            const locked = k === 'tone' && !!profile;
            return <label className={locked ? 'compose-control field-disabled' : 'compose-control'} key={k}>{t(`choice.${k}`)}
              <select {...field(k, t(`choice.${k}`))} value={k === 'tone' ? tone : form[k]} disabled={locked}>{choices[k].map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>)}</select>
            </label>;
          })}
        </div>
        <div className="compose-profile-row">
          <label className="compose-control">{t('common.styleProfile')}
            <select value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value, tone: profiles.find((p) => p.id === e.target.value)?.default_tone || prefs.tone })}>
              <option value="">{t('common.noProfile')}</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <button type="button" className="compose-generate-btn" onClick={generate} disabled={busy}>{t(busy ? 'common.writing' : 'compose.write')}</button>
        {!options.length && warnBox}
        {options.length > 0 && <>
          <div className="segmented options-slider" style={{ '--count': options.length, '--active': activeIdx }}>
            {options.map((o, i) => <button key={i} type="button" aria-pressed={activeIdx === i} onClick={() => setActiveIdx(i)}>{t('compose.option', { n: i + 1 })}</button>)}
          </div>
          <div className="compose-compare-grid">
            <div className="compose-compare-label">
              <span>{t('common.edit')}</span>
              <ResetButton disabled={text === original} onReset={resetActiveOption} />
            </div>
            <div className="compose-edit-wrap">
              <textarea aria-label={t('compose.message')} value={text} onChange={(e) => updateActiveText(e.target.value)} />
            </div>
            <span className="compose-compare-label">{t('compose.preview')}</span>
            <div className="bubble"><div className="preview">{format(text)}</div></div>
          </div>
          {warnBox}
          <div className="compose-save-row">
            <button type="button" disabled={saving || !targets.length || !text.trim()} onClick={save}>{t('common.save')}</button>
            <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> {t('common.useForTraining')}</label>
          </div>
        </>}
      </> : tab === 'Drafts' ? <>
        <div className="drafts-filters">
          <label>{t('drafts.filterStatus')}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['all', 'draft', 'scheduled', 'sent'].map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
            </select>
          </label>
          <label>{t('drafts.filterContact')}
            <select value={byPhone} onChange={(e) => setPhoneFilter(e.target.value)}>
              <option value="all">{t('status.all')}</option>
              {numbers.map((n) => <option key={n} value={n}>{formatContact(names[n], n)}</option>)}
            </select>
          </label>
          <label>{t('common.styleProfile')}
            <select value={byProfile} onChange={(e) => setProfileFilter(e.target.value)}>
              <option value="all">{t('status.all')}</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>{t('drafts.sort')}
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {['desc', 'asc'].map((s) => <option key={s} value={s}>{t(`drafts.${s}`)}</option>)}
            </select>
          </label>
        </div>
        {!own.length ? <p>{t('drafts.empty')} <button className="inline-action" onClick={() => setTab('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>
          : !shown.length && <p>{t('drafts.noMatch')}</p>}
        {ordered.map((m, i) => <Fragment key={m.id}>
          {(!i || day(ordered[i - 1]) !== day(m)) && <div className="drafts-date-divider">{day(m)}</div>}
          <button type="button" className="bubble draft-clickable" aria-haspopup="dialog"
          onClick={(e) => { opener.current = e.currentTarget; setActiveDraftId(m.id); }}>
          <span className="bubble-time">{t('drafts.madeOn', { time: formatTime(m.created_at, lang) })}</span>
          <span className="preview">{format(m.final_text)}</span>
          <span className="draft-meta">
            <span>{formatContact(names[m.phone_e164], m.phone_e164)}</span>
            <b className={`status-pill is-${m.status}`}>{t(`status.${m.status}`)}</b>
          </span>
        </button>
        </Fragment>)}
      </> : tab === 'Contacts' ? <Contacts contacts={contacts} country={prefs.country} reload={loadContacts} say={setNote} go={setTab} />
      : tab === 'Settings' ? <Settings key={JSON.stringify(prefs)} values={prefs} choices={choices} onSaved={apply} say={setNote} />
      : tab === 'Style Profiles' ? <Profiles profiles={profiles} messages={rows} tones={choices.tone} go={setTab} reload={loadProfiles} distill={distill} say={setNote} />
      : tab === 'Training Data' ? <Training onOpenMessage={(id, el) => { opener.current = el; setActiveDraftId(id); }} go={setTab} messages={rows} profiles={profiles} change={change} reload={load} say={setNote} />
      : tab === 'Guide' ? <Guide go={setTab} />
      : <Overview messages={rows} go={setTab} />}
    </main>
    <details className="logs-panel" open>
      <summary>{t('logs.title')}</summary>
      {!logs.length && <p>{t('logs.empty')}</p>}
      <ol>{logs.map((x) => <li key={x.id} className={`is-${x.level}`}><time>{formatTime(x.time, lang)}</time>{t(...[].concat(x.msg))}</li>)}</ol>
    </details>
    </div>
    {activeDraft && <DraftModal key={activeDraft.id} message={activeDraft} name={names[activeDraft.phone_e164]} profiles={profiles}
      say={setNote} change={change} edit={editRow} reload={load} onClose={() => setActiveDraftId(null)} />}
  </>;
}
