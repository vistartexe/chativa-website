'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { normalize, waLink, isLong, approved, formatContact, getPhoneFormatExamples } from '../lib/wa';
import PhoneInput from './PhoneInput';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training, { TrainingSavedPanel } from './Training';
import ResetButton from './ResetButton';
import { groupDrafts, batchItems, formatBatchRecipients, countBatchStatuses } from '../lib/drafts';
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

function BatchStatus({ items }) {
  const { t } = usePrefs();
  return <span className="batch-status-group">
    {countBatchStatuses(items).map(({ status, count }) => <b key={status} className={`status-pill is-${status}`}>{`${t(`status.${status}`)}: ${count}`}</b>)}
  </span>;
}

// items holds one message, or every message of a batch.
function DraftModal({ items, names, profiles, changeMany, edit, reload, onClose, say }) {
  const { t } = usePrefs();
  const m = items[0];
  const batch = items.length > 1;
  const ids = items.map((x) => x.id);
  // Decided on open: one shared text for the whole batch, or a personal text per recipient.
  const [uniform] = useState(() => items.every((x) => x.final_text === m.final_text));
  const [picked, setPicked] = useState(m.id);
  const current = items.find((x) => x.id === picked) || m;
  // What is typed lives here, so a reload cannot overwrite it.
  const [texts, setTexts] = useState({});
  const textOf = (x) => texts[x.id] ?? x.final_text;
  const saved = useRef(Object.fromEntries(items.map((x) => [x.id, x.final_text])));
  const latest = useRef({ ...saved.current });
  const write = (value) => {
    const targets = uniform ? ids : [current.id];
    const patch = Object.fromEntries(targets.map((id) => [id, value]));
    Object.assign(latest.current, patch);
    setTexts((s) => ({ ...s, ...patch }));
    edit(targets, value);
  };
  // Saved on blur and again on close, because closing with Escape never blurs the field. Never trimmed.
  const commit = async () => {
    const changed = new Map();
    for (const [id, text] of Object.entries(latest.current)) {
      if (text !== saved.current[id]) changed.set(text, [...(changed.get(text) || []), id]);
    }
    for (const [text, list] of changed) {
      const before = list.map((id) => saved.current[id]);
      list.forEach((id) => { saved.current[id] = text; });
      if (!await changeMany(list, { final_text: text })) list.forEach((id, i) => { saved.current[id] = before[i]; });
    }
  };
  const close = () => { commit(); onClose(); };
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  const remove = async () => {
    if (!confirm(batch ? t('drafts.confirmDeleteBatch', { n: items.length }) : t('drafts.confirmDelete'))) return;
    if (!await changeMany(ids)) return;
    say(batch ? ['note.batchDeleted', { n: items.length }] : 'note.deleted');
    onClose();
  };
  const delivery = (x) => <Send say={say} phone={x.phone_e164} text={textOf(x)}
    extra={<><span className="action-sep" /><button onClick={() => changeMany([x.id], { status: 'sent' })}>{t('common.markSent')}</button></>}
    direct={{ schedule: true, body: { messageId: x.id, text: textOf(x) }, status: x.status, at: x.scheduled_at, error: x.send_error, onDone: reload }} />;
  const status = m.imported ? 'imported' : m.status;
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="draft-title">
      <div className="modal-head">
        <div className="modal-title">
          <h3 id="draft-title">{batch ? t('drafts.batchTitle', { n: items.length }) : m.imported ? t('training.saved') : formatContact(names[m.phone_e164], m.phone_e164)}</h3>
          {batch ? <BatchStatus items={items} /> : <b className={`status-pill is-${status}`}>{t(`status.${status}`)}</b>}
        </div>
        <button type="button" className="modal-close" autoFocus aria-label={t('common.close')} title={t('common.close')} onClick={close}>×</button>
      </div>
      <div className="modal-edit-head">
        <span className="field-head">{t('common.edit')}</span>
        {!uniform && batch && <label className="field-label">{t('drafts.batchRecipient')}
          <select value={current.id} onChange={(e) => setPicked(e.target.value)}>
            {items.map((x, i) => <option key={x.id} value={x.id}>{i + 1}. {formatContact(names[x.phone_e164], x.phone_e164)}</option>)}
          </select>
        </label>}
      </div>
      <div className="compose-edit-wrap">
        {/* Enter and Shift+Enter both add a line; neither reaches a dialog or button handler. */}
        <textarea aria-label={t('drafts.message')} value={textOf(current)} onChange={(e) => write(e.target.value)} onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()} />
      </div>
      <span className="field-head">{t('compose.preview')}</span>
      <div className="bubble"><div className="preview">{format(textOf(current))}</div></div>
      {!m.imported && (batch ? <div className="batch-recipients-list">
        {items.map((x, i) => <div className="batch-recipient-block" key={x.id}>
          <div className="batch-recipient-head">
            <span className="batch-recipient-name">{i + 1}. {formatContact(names[x.phone_e164], x.phone_e164)}</span>
            <b className={`status-pill is-${x.status}`}>{t(`status.${x.status}`)}</b>
          </div>
          {delivery(x)}
        </div>)}
      </div> : delivery(m))}
      <div className="row">
        <label className="field-label">{t('common.styleProfile')}
          <select aria-label={t('drafts.profileFor')} value={m.style_profile_id || ''} onChange={(e) => changeMany(ids, { style_profile_id: e.target.value || null })}>
            <option value="">{t('common.noProfile')}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={items.every((x) => x.use_for_training)} onChange={(e) => changeMany(ids, { use_for_training: e.target.checked })} /> {t('common.useForTraining')}</label>
      </div>
      <div className="row modal-danger">
        <button className="btn-danger" onClick={remove}>{t('common.delete')}</button>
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
  // { type: 'single', id, source } or { type: 'batch', batchId, source }
  const [activeModal, setActiveModal] = useState(null);
  const activeModalRef = useRef(null);
  activeModalRef.current = activeModal;
  const opener = useRef(null);
  useEffect(() => { if (!activeModal) opener.current?.focus(); }, [activeModal]);
  // Typed input on these pages lives here so it survives switching tabs.
  const [contactsDraft, setContactsDraft] = useState({ form: { display_name: '', phone_e164: '', tags: '', notes: '' }, picked: '' });
  const [profilesDraft, setProfilesDraft] = useState({ name: '', tone: choices.tone[0] });
  const [trainingDraft, setTrainingDraft] = useState({ raw: '', me: '', hide: '', profile: '', fileName: '', file: null, busy: false });
  const [toast, setToast] = useState(null);
  const [logsByPage, setLogsByPage] = useState({ Compose: [], Drafts: [] });
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const seq = useRef(0);
  // Only Compose and Drafts keep logs; messages from other pages just show as a toast.
  const log = (msg, level, page = tab) => {
    const id = ++seq.current;
    if (page === 'Compose' || page === 'Drafts') {
      setLogsByPage((all) => ({ ...all, [page]: [{ id, time: Date.now(), level, msg }, ...all[page]].slice(0, 200) }));
    }
    return id;
  };
  const setNote = (msg, page = tab) => {
    if (!msg) return setToast(null);
    const level = / |noServer|bad|invalid|fail|need|duplicate|blocked|wait|already|nothing/i.test([].concat(msg)[0]) ? 'error' : 'success';
    setToast({ id: log(msg, level, page), msg, level });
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
      // Not while the pop-up is open, so a poll cannot undo an edit in progress.
      if (!document.hidden && !activeModalRef.current && document.activeElement?.tagName !== 'TEXTAREA') load();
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
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, created_at, opened_at, sent_at, compose_duration_ms, scheduled_at, wa_message_id, send_error, batch_id, batch_pos').order('created_at', { ascending: false });
    if (error) setNote(error.message, tabRef.current); else {
      setRows(data);
      if (!landed.current) { landed.current = true; if (!data.length) setTab('Guide'); }
    }
  }

  async function generate() {
    warnings.forEach((w) => log(w, 'error', 'Compose'));
    setOptions([]); setEditedOptions([]); setActiveIdx(0); made.current = {};
    setBusy(true); setNote('');
    const note = (msg) => setNote(msg, 'Compose');
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, tone, numbers: undefined, phone: !tableActive && phones.length === 1 ? phones[0] : null, variables: variables.length ? variables : undefined }) });
      const d = await r.json();
      if (!r.ok) return note(d.error);
      setOptions(d.options); setEditedOptions(d.options);
    } catch { note('common.noServer'); }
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
    warnings.forEach((w) => log(w, 'error', 'Compose'));
    // A message already saved from here is not added again.
    const fresh = targets.filter((x) => !made.current[x.phone + x.text]);
    if (!fresh.length) return setNote('note.already', 'Compose');
    setSaving(true);
    const batchId = fresh.length > 1 ? crypto.randomUUID() : null;
    const { data, error } = await db().from('messages').insert(fresh.map((x, i) => ({
      batch_id: batchId, batch_pos: batchId ? i : null,
      phone_e164: x.phone, prompt_input: form.prompt, incoming_context: form.incoming,
      generated_text: x.generated, final_text: x.text, status: 'draft', use_for_training: train, style_profile_id: form.profile || null,
      compose_duration_ms: started.current ? Math.min(Date.now() - started.current, 2000000000) : null }))).select('id, phone_e164, final_text');
    data?.forEach((m) => { made.current[m.phone_e164 + m.final_text] = m.id; });
    if (!error) started.current = 0;
    setSaving(false);
    setNote(error ? error.message : fresh.length === 1 ? 'note.draftSaved' : ['note.draftsSaved', { n: fresh.length }], 'Compose');
    load();
  }
  // Updates the rows, or deletes them when there is no patch.
  async function changeMany(ids, patch) {
    const q = db().from('messages');
    const { error } = await (patch ? q.update(patch) : q.delete()).in('id', ids);
    if (error) setNote(error.message);
    load();
    return !error;
  }
  const change = (id, patch) => changeMany([id], patch);
  const editRows = (ids, final_text) => setRows((list) => list.map((r) => ids.includes(r.id) ? { ...r, final_text } : r));
  const own = rows.filter((m) => !m.imported);
  const numbers = [...new Set(own.map((m) => m.phone_e164))];
  // A filter whose number or profile has since gone falls back to All.
  const byPhone = numbers.includes(phoneFilter) ? phoneFilter : 'all';
  const byProfile = profiles.some((p) => p.id === profileFilter) ? profileFilter : 'all';
  // A batch shows if at least one of its messages matches each filter.
  const shown = groupDrafts(own).filter((g) => (filter === 'all' || g.items.some((m) => m.status === filter))
    && (byPhone === 'all' || g.items.some((m) => m.phone_e164 === byPhone))
    && (byProfile === 'all' || g.items.some((m) => m.style_profile_id === byProfile)));
  const modalItems = !activeModal ? []
    : activeModal.type === 'batch' ? batchItems(rows, activeModal.batchId)
    : rows.filter((m) => m.id === activeModal.id);
  // Never leave the page locked behind a pop-up whose messages are gone.
  useEffect(() => { if (activeModal && !modalItems.length) setActiveModal(null); }, [activeModal, modalItems.length]);
  const hasRightPanel = tab === 'Compose' || tab === 'Drafts' || tab === 'Training Data';
  const pageLogs = logsByPage[tab] || [];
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
    <div className="shell" inert={modalItems.length > 0}>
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
            {pages.map((p) => <button key={p} className="nav-item" title={collapsed ? t(`page.${p}`) : undefined} aria-current={tab === p ? 'page' : undefined} onClick={() => {
              setTab(p);
              if (window.matchMedia('(max-width: 700px)').matches) setRail('collapsed');
            }}>
              <Icon name={p} /><span className="label">{t(`page.${p}`)}</span>
            </button>)}
          </Fragment>)}
          <button className="nav-item" title={collapsed ? t('nav.signOut') : undefined} onClick={async () => { await db().auth.signOut(); location.assign('/login'); }}>
            <Icon name="signOut" /><span className="label">{t('nav.signOut')}</span>
          </button>
        </nav>
      </aside>
    <div key={tab} className={`page-content${hasRightPanel ? ' has-right-panel' : ''}`}>
    <main tabIndex={-1} className={tab === 'Compose' || tab === 'Drafts' ? 'is-compose' : tab === 'Style Profiles' ? 'is-profiles' : undefined}>
      <PageHeader key={tab} page={tab} />
      {tab === 'Compose' ? <>
        <div className="compose-switches">
          <Toggle label={t('compose.insertVariable')} on={useVariables} onToggle={toggleVariables} />
          <Toggle label={t('compose.uploadCsv')} on={useCsv} disabled={!useVariables} onToggle={toggleCsv} />
        </div>
        {useVariables && useCsv && <>
          <div className="field-head">
            <label htmlFor="compose-csv">{t('compose.uploadCsvTitle')}</label>
            <ResetButton disabled={!fileName} onReset={clearCsv} />
          </div>
          <div className="compose-csv-row">
            <input id="compose-csv" ref={csvInput} className="file-input" type="file" accept=".csv,text/csv" aria-label={t('compose.csvFile')} onChange={(e) => loadCsv(e.target.files[0])} />
            <button type="button" onClick={downloadTemplate}>{t('compose.downloadTemplate')}</button>
          </div>
          <p className="hint">{t('compose.uploadCsvNote')}</p>
          <div className="compose-or-divider"><span>{t('common.or')}</span></div>
        </>}
        <div className="field-head">
          <label htmlFor="compose-numbers">{t('compose.numbersLabel')}</label>
          <ResetButton disabled={!form.numbers} onReset={() => setField('numbers', '')} />
        </div>
        <PhoneInput country={composeCountry} onCountryChange={setComposeCountry} disabled={tableActive} placeholder={t('compose.numbers')} {...field('numbers', t('compose.numbers'))} />
        <p className="hint">{tableActive ? t('compose.csvWins') : t('compose.numbersHint', getPhoneFormatExamples(composeCountry))}</p>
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
              <select {...field(k, t(`choice.${k}`))} value={k === 'tone' ? tone : form[k]} disabled={locked}>{choices[k].map((o) => <option key={o} value={o}>{t(k === 'language' ? `settings.languageOption.${o}` : `opt.${o}`)}</option>)}</select>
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
        {!own.length ? <p><span>{t('drafts.empty')}</span><button className="inline-action" onClick={() => setTab('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>
          : !shown.length && <p>{t('drafts.noMatch')}</p>}
        {ordered.map((g, i) => <Fragment key={g.key}>
          {(!i || day(ordered[i - 1]) !== day(g)) && <div className="drafts-date-divider">{day(g)}</div>}
          <button type="button" className="bubble draft-clickable" aria-haspopup="dialog"
          onClick={(e) => { opener.current = e.currentTarget; setActiveModal(g.isBatch ? { type: 'batch', batchId: g.batchId, source: 'Drafts' } : { type: 'single', id: g.items[0].id, source: 'Drafts' }); }}>
          <span className="bubble-time">{t('drafts.madeOn', { time: formatTime(g.created_at, lang) })}</span>
          <span className="preview">{format(g.items[0].final_text)}</span>
          <span className="draft-meta">
            <span>{g.isBatch ? formatBatchRecipients(g.items, names, t) : formatContact(names[g.items[0].phone_e164], g.items[0].phone_e164)}</span>
            {g.isBatch ? <BatchStatus items={g.items} /> : <b className={`status-pill is-${g.items[0].status}`}>{t(`status.${g.items[0].status}`)}</b>}
          </span>
        </button>
        </Fragment>)}
      </> : tab === 'Contacts' ? <Contacts draft={contactsDraft} setDraft={setContactsDraft} contacts={contacts} country={prefs.country} reload={loadContacts} say={setNote} go={setTab} />
      : tab === 'Settings' ? <Settings key={JSON.stringify(prefs)} values={prefs} choices={choices} onSaved={apply} say={setNote} />
      : tab === 'Style Profiles' ? <Profiles draft={profilesDraft} setDraft={setProfilesDraft} profiles={profiles} messages={rows} tones={choices.tone} go={setTab} reload={loadProfiles} distill={distill} say={setNote} />
      : tab === 'Training Data' ? <Training draft={trainingDraft} setDraft={setTrainingDraft} messages={rows} profiles={profiles} reload={load} say={setNote} />
      : tab === 'Guide' ? <Guide go={setTab} />
      : <Overview messages={rows} go={setTab} />}
    </main>
    {(tab === 'Compose' || tab === 'Drafts') && <details className="right-panel logs-panel" open>
      <summary>{t('logs.title')}</summary>
      <p className="hint">{t('logs.description')}</p>
      {!pageLogs.length && <p>{t('logs.empty')}</p>}
      <ol>{pageLogs.map((x) => <li key={x.id} className={`is-${x.level}`}><time>{formatTime(x.time, lang)}</time>{t(...[].concat(x.msg))}</li>)}</ol>
    </details>}
    {tab === 'Training Data' && <TrainingSavedPanel messages={rows} change={change} go={setTab}
      onOpenMessage={(id, el) => { opener.current = el; setActiveModal({ type: 'single', id, source: 'Training Data' }); }} />}
    </div>
    </div>
    {modalItems.length > 0 && <DraftModal key={activeModal.batchId || activeModal.id} items={modalItems} names={names} profiles={profiles}
      say={(msg) => setNote(msg, activeModal.source)} changeMany={changeMany} edit={editRows} reload={load} onClose={() => setActiveModal(null)} />}
  </>;
}
