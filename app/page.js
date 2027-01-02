'use client';
import SetupBanner from './SetupBanner';
import { Fragment, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '../lib/supabase';
import { isCountryLocked, waLink, isLong, approved, formatContact, getPhoneFormatExamples, collectPhones, detectCountryFromE164 } from '../lib/wa';
import PhoneInput from './PhoneInput';
import Contacts from './Contacts';
import Settings from './Settings';
import Profiles from './Profiles';
import Training, { TrainingSavedPanel } from './Training';
import ResetButton from './ResetButton';
import { groupDrafts, batchItems, formatBatchRecipients, countBatchStatuses, formatBatchIds, isDuplicateDraft } from '../lib/drafts';
import Direct from './Direct';
import GatewayStatus from './GatewayStatus';
import { parseCsv, headerVariables, placeholders, buildCsvTemplate, fill, MAX_ROWS, hasPhoneHeader, analyzeTableRecipients, formatValidRecipients, stripPhoneFromData, serializeVariableTable, parseModalVariableTable } from '../lib/batch';
import Overview from './Overview';
import Guide from './Guide';
import PageHeader from './PageHeader';
import { formatDate, formatTime } from '../lib/date';
import Icon, { ToneIcon, InfoCircleIcon } from './Icons';
import { notice, noticeText, shortId } from '../lib/notice';
import { occupiedFrom, getActiveSendCooldown, formatShiftDuration, GRACE_WINDOW_MS, TIMEFRAME_ERROR } from '../lib/cooldown';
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
const format = (t) => String(t ?? '').split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((s, i) => {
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

// The columns an edit in the pop-up can change.
// The database returns variable_data with its keys in another order, so compare with the keys sorted.
const stable = (v) => JSON.stringify(v, (key, value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort()) : value);
const braced = (list) => list.map((x) => `{{${x}}}`).join(', ');

// items holds one message, or every message of a batch. siblings is the whole batch even when only one row is open.
function DraftModal({ items, siblings, rows, names, profiles, sendingIds, onSendStart, onSendComplete, changeMany, reload, onClose, say, focusId, highlightId, gatewayOffline, onGatewayOffline }) {
  const [schedulingBusy, setSchedulingBusy] = useState(false);
  const sched = { schedulingBusy, gatewayOffline, onGatewayOffline, onScheduleStart: () => setSchedulingBusy(true), onScheduleEnd: () => setSchedulingBusy(false) };
  const { t } = usePrefs();
  const m = items[0];
  const batch = items.length > 1;
  const ids = items.map((x) => x.id);
  // Editing is locked while anything here is sending, while a batch has a schedule, and when every message is sent.
  const lock = items.some((x) => sendingIds.has(x.id)) ? 'drafts.lockSending'
    : siblings.length > 1 && siblings.some((x) => x.status === 'scheduled') ? 'drafts.lockScheduled'
    : !m.imported && items.every((x) => x.status === 'sent') ? 'drafts.lockSent' : null;
  // One shared text for the whole batch, or a personal text per recipient. Set on open and when the table fills the texts.
  const [uniform, setUniform] = useState(() => items.every((x) => x.final_text === m.final_text));
  const [picked, setPicked] = useState(focusId || m.id);
  const current = items.find((x) => x.id === picked) || m;
  // Unsaved edits live here, so a reload cannot overwrite them. Nothing is stored until Save.
  const [staged, setStaged] = useState({});
  const val = (x) => ({ ...x, ...staged[x.id] });
  const textOf = (x) => val(x).final_text;
  const changesOf = (x) => Object.fromEntries(Object.entries(staged[x.id] || {}).filter(([k, v]) => stable(v ?? null) !== stable(x[k] ?? null)));
  const changed = items.filter((x) => Object.keys(changesOf(x)).length);
  const dirty = changed.length > 0;
  const put = (patches) => setStaged((s) => {
    const next = { ...s };
    for (const [id, patch] of Object.entries(patches)) next[id] = { ...next[id], ...patch };
    return next;
  });
  const stage = (targets, patch) => put(Object.fromEntries(targets.map((id) => [id, patch])));

  // The variable table: on when this draft was saved from one.
  const [initial, setInitial] = useState(() => ({
    on: !m.imported && items.some((x) => x.variable_data && Object.keys(x.variable_data).length > 0),
    table: serializeVariableTable(items),
    noTemplate: batch && !items.some((x) => x.template_text) && !items.every((x) => x.final_text === m.final_text),
  }));
  const [useTable, setUseTable] = useState(initial.on);
  const [table, setTable] = useState(initial.table);
  // The text with {{variables}}, shared by every recipient. null until there is one.
  const [template, setTemplate] = useState(() => items.find((x) => x.template_text)?.template_text ?? null);
  const shownTemplate = template ?? textOf(current);
  // Something typed that could not be applied because the table has a problem.
  const [unapplied, setUnapplied] = useState(false);

  // The table has no phone column, so {{phone}} takes the recipient's own number.
  const filled = (text, row, i) => fill(text, { ...row, phone: `+${items[i].phone_e164}` });
  function readTable(raw, text) {
    // No table and no {{variables}}: this is plain text.
    if (!raw.trim() && !placeholders(text).length) return { plain: true, problems: [] };
    const { error, count, rows: data } = parseModalVariableTable(raw, items.length);
    if (error) return { problems: [{ tone: error === 'drafts.phoneHeaderNotAllowed' ? 'error' : 'warning', msg: [error, { n: items.length, count }] }] };
    const absent = placeholders(text).filter((v) => v !== 'phone' && !(v in data[0]));
    const problems = absent.length ? [{ tone: 'warning', msg: ['compose.missingColumns', { list: braced(absent) }] }] : [];
    data.forEach((row, i) => {
      const empty = [...new Set(filled(text, row, i).missing.filter((v) => !absent.includes(v.toLowerCase())))];
      if (empty.length) problems.push({ tone: 'warning', msg: ['drafts.tableRecipient', { n: i + 1, problem: t('compose.missing', { fields: empty.join(', ') }) }] });
    });
    return { rows: data, problems };
  }
  const problems = useTable ? readTable(table, shownTemplate).problems : [];

  // Typing a plain message drops the template, which no longer describes it.
  const writePlain = (value) => {
    const targets = uniform ? ids : [current.id];
    if (targets.length === items.length) setTemplate(null);
    setUnapplied(false);
    put(Object.fromEntries(targets.map((id) => [id, { final_text: value, template_text: null, variable_columns: null, variable_data: null }])));
  };
  // Fills every recipient's message from the template and the table. An invalid table changes nothing.
  function applyTable(text, raw, fromTable) {
    const result = readTable(raw, text);
    if (result.plain) return writePlain(text);
    // A batch with separate texts and no {{variables}} keeps them while only the table is typed.
    if (fromTable && template === null && !placeholders(text).length && !uniform) return;
    setTemplate(text);
    setUnapplied(result.problems.length > 0);
    if (result.problems.length) return;
    const columns = headerVariables(raw);
    const patches = Object.fromEntries(items.map((x, i) => [x.id,
      { final_text: filled(text, result.rows[i], i).text, template_text: text, variable_columns: columns, variable_data: result.rows[i] }]));
    setUniform(new Set(Object.values(patches).map((p) => p.final_text)).size === 1);
    put(patches);
  }

  const [saving, setSaving] = useState(false);
  const invalid = useTable && (unapplied || problems.length > 0);
  async function save() {
    setSaving(true);
    let ok = true;
    // Text changes go separately, so only those are logged as "was edited".
    const edited = (x) => 'final_text' in changesOf(x);
    for (const list of [changed.filter(edited), changed.filter((x) => !edited(x))]) {
      if (list.length) ok = await changeMany(list.map((x) => x.id), (id) => changesOf(items.find((x) => x.id === id))) && ok;
    }
    if (ok) { setStaged({}); setInitial((i) => ({ ...i, table })); }
    setSaving(false);
  }
  const toggleTable = () => setUseTable(!useTable);
  const resetTable = () => { setTable(initial.table); applyTable(shownTemplate, initial.table, true); };
  const pending = dirty || (useTable && unapplied);
  const close = () => {
    if (pending && !confirm(t('drafts.confirmLeave'))) return;
    onClose();
  };
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  useEffect(() => {
    if (!pending) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);
  const remove = async () => {
    if (!confirm(batch ? t('drafts.confirmDeleteBatch', { n: items.length }) : t('drafts.confirmDelete'))) return;
    if (await changeMany(ids)) onClose();
  };
  const markSent = (x) => changeMany([x.id], { status: 'sent', sent_at: new Date().toISOString(), scheduled_at: null, send_error: null });
  const markDraft = (x) => changeMany([x.id], { status: 'draft', sent_at: null, scheduled_at: null, send_error: null });
  const delivery = (x) => dirty ? <p className="hint">{t('drafts.saveFirst')}</p> : <Send say={say} phone={x.phone_e164} text={textOf(x)}
    extra={<><span className="action-sep" />{x.status === 'sent'
      ? <button disabled={sendingIds.has(x.id)} onClick={() => markDraft(x)}>{t('common.markDraft')}</button>
      : <button disabled={sendingIds.has(x.id)} onClick={() => markSent(x)}>{t('common.markSent')}</button>}</>}
    direct={{ schedule: true, body: { messageId: x.id, text: textOf(x) }, status: x.status, at: x.scheduled_at, error: x.send_error,
      rows, onDone: reload, onSendStart, onSendComplete, ...sched }} />;
  const profileSelect = (x, targets) => <label className="field-label">{t('common.styleProfile')}
    <select aria-label={t('drafts.profileFor')} disabled={!!lock || saving} value={val(x).style_profile_id || ''} onChange={(e) => stage(targets, { style_profile_id: e.target.value || null })}>
      <option value="">{t('common.noProfile')}</option>
      {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  </label>;
  const trainBox = (x, targets) => <label><input type="checkbox" disabled={!!lock || saving} checked={Boolean(val(x).use_for_training)} onChange={(e) => stage(targets, { use_for_training: e.target.checked })} /> {t('common.useForTraining')}</label>;
  const batchProfiles = new Set(items.map((x) => val(x).style_profile_id || ''));
  const trained = items.filter((x) => val(x).use_for_training).length;
  const config = batch && <div className="row batch-recipient-meta">
    <label className="field-label">{t('common.styleProfile')}
      <select id="batch-style-profile" disabled={!!lock || saving} value={batchProfiles.size > 1 ? '__mixed__' : [...batchProfiles][0]} onChange={(e) => stage(ids, { style_profile_id: e.target.value || null })}>
        {batchProfiles.size > 1 && <option value="__mixed__" disabled>{t('drafts.mixed')}</option>}
        <option value="">{t('common.noProfile')}</option>
        {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    <label><input id="batch-use-for-training" type="checkbox" disabled={!!lock || saving} checked={trained === items.length}
      ref={(el) => { if (el) el.indeterminate = trained > 0 && trained < items.length; }}
      onChange={(e) => stage(ids, { use_for_training: e.target.checked })} /> {t('common.useForTraining')}</label>
  </div>;
  const status = m.imported ? 'imported' : m.status;
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="draft-title">
      <div className="modal-head">
        <div className="modal-title">
          <h3 id="draft-title">{batch ? t('drafts.batchTitle', { n: items.length }) : m.imported ? t('training.saved') : formatContact(names[m.phone_e164], m.phone_e164)}</h3>
          {!batch && <span className="message-id">#{shortId(m.id)}</span>}
          {batch ? <BatchStatus items={items} /> : <b className={`status-pill is-${status}`}>{t(`status.${status}`)}</b>}
        </div>
        <button type="button" className="modal-close" autoFocus aria-label={t('common.close')} title={t('common.close')} onClick={close}>×</button>
      </div>
      {!m.imported && <div className="modal-toggle"><Toggle label={t('drafts.variableTableEdit')} on={useTable} disabled={!!lock} onToggle={toggleTable} /></div>}
      {useTable && <div className="draft-table">
        <div className="field-head is-row">
          <label htmlFor="draft-variable-table">{t('field.variableTable')}</label>
          <ResetButton disabled={!!lock || table === initial.table} onReset={resetTable} />
        </div>
        <textarea id="draft-variable-table" rows="4" spellCheck="false" disabled={!!lock || saving} placeholder={'name,company\nSari,Toko Maju'} value={table}
          onChange={(e) => { setTable(e.target.value); applyTable(shownTemplate, e.target.value, true); }}
          onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()} />
        {problems.slice(0, 5).map((p, i) => <p className={`alert tone-${p.tone}`} role="alert" key={i}><ToneIcon tone={p.tone} /><span>{t(...p.msg)}</span></p>)}
        {initial.noTemplate && <p className="alert tone-warning"><InfoCircleIcon /><span>{t('drafts.noTemplate')}</span></p>}
        {batch && <p className="hint draft-table-hint">{t('drafts.tableOrderHint')}</p>}
      </div>}
      <div className="modal-edit-head">
        <span className="field-head">{t('drafts.message')} <span className="req-star" aria-hidden="true">*</span></span>
        {batch && (!uniform || useTable) && <label className="field-label">{t('drafts.batchRecipient')}
          <select value={current.id} onChange={(e) => setPicked(e.target.value)}>
            {items.map((x, i) => <option key={x.id} value={x.id}>{i + 1}. {formatContact(names[x.phone_e164], x.phone_e164)}</option>)}
          </select>
        </label>}
      </div>
      {lock && <p className="alert tone-warning" id="edit-lock"><InfoCircleIcon /><span>{t(lock)}</span></p>}
      <div className={lock ? 'compose-edit-wrap is-locked' : 'compose-edit-wrap'}>
        {/* Enter and Shift+Enter both add a line; neither reaches a dialog or button handler. */}
        <textarea aria-required="true" aria-label={t('drafts.message')} aria-describedby={lock ? 'edit-lock' : undefined} disabled={!!lock || saving}
          value={useTable ? shownTemplate : textOf(current)} onChange={(e) => useTable ? applyTable(e.target.value, table) : writePlain(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()} />
      </div>
      <span className="field-head">{t('compose.preview')}</span>
      <div className="bubble"><div className="preview">{format(textOf(current))}</div></div>
      {!m.imported && (batch ? <div className="batch-recipients-list">
        {items.map((x, i) => <div className={highlightId === x.id ? 'batch-recipient-block is-highlighted' : 'batch-recipient-block'} id={`recipient-${x.id}`} key={x.id}>
          <div className="batch-recipient-head">
            <span className="batch-recipient-name">{i + 1}. {formatContact(names[x.phone_e164], x.phone_e164)} <span className="message-id">#{shortId(x.id)}</span></span>
            <b className={`status-pill is-${x.status}`}>{t(`status.${x.status}`)}</b>
          </div>
          {delivery(x)}
          <div className="batch-recipient-meta">{profileSelect(x, [x.id])}{trainBox(x, [x.id])}</div>
        </div>)}
      </div> : delivery(m))}
      {!batch && <div className="row batch-recipient-meta">{profileSelect(m, ids)}{trainBox(m, ids)}</div>}
      {!m.imported && siblings.length > 1 && <ScheduleAll {...sched} config={config} dirty={dirty} items={siblings} rows={rows} textOf={textOf} onSendStart={onSendStart} onSendComplete={onSendComplete} reload={reload} say={say} />}
      <div className="row modal-danger">
        <button className="btn-danger" onClick={remove}>{t('common.delete')}</button>
        <button disabled={!dirty || !!lock || invalid || saving} onClick={save}>{t(saving ? 'drafts.saving' : 'drafts.save')}</button>
      </div>
    </div>
  </div>;
}

// Schedules every unsent recipient, one request at a time, so the server spaces each after the last.
function ScheduleAll({ items, rows, textOf, onSendStart, onSendComplete, reload, say, schedulingBusy, gatewayOffline, onGatewayOffline, onScheduleStart, onScheduleEnd, config, dirty }) {
  const { t, lang } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState('');
  const todo = items.filter((x) => x.status !== 'sent');
  async function run(base, now) {
    setBusy(true);
    onScheduleStart();
    let first = now && !getActiveSendCooldown(occupiedFrom(rows).sent).blocked;
    for (const x of todo) {
      onSendStart(x.id);
      const post = (url, extra) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messageId: x.id, phone: x.phone_e164, text: textOf(x), ...extra }) });
      const id = shortId(x.id);
      try {
        let r = first && await post('/api/whatsapp/send');
        const sent = r && r.status !== 429;
        first = false;
        if (!sent) r = await post('/api/schedule', { scheduledAt: new Date(Math.max(base, Date.now() + 2000)).toISOString(), autoShift: true });
        const d = await r.json();
        if (!r.ok) { if (d.gatewayOffline) onGatewayOffline(); say(d.error); break; }
        const target = { kind: 'message', id: x.id };
        if (d.shiftedByMs > 1000 && !now) say({ text: ['note.shifted', { id, duration: formatShiftDuration(d.shiftedByMs, lang) }], target });
        say({ text: [sent ? 'note.sent' : 'note.scheduled', { id }], target });
      } catch { onGatewayOffline(); say('schedule.gatewayOffline'); break; }
      finally { onSendComplete(x.id); reload(x.id); }
    }
    setBusy(false);
    onScheduleEnd();
  }
  const locked = busy || schedulingBusy || dirty;
  if (!todo.length && !config) return null;
  return <div className="schedule-all">
    <span className="field-head">{t('schedule.batchTitle')}</span>
    {!todo.length ? null : dirty ? <p className="hint">{t('drafts.saveFirst')}</p> : gatewayOffline ? <p className="alert tone-warning" role="alert"><InfoCircleIcon /><span>{t('schedule.gatewayOffline')}</span></p>
    : <div className="schedule-grid">
      <div className="schedule-quick-row">
        <button disabled={locked} onClick={() => run(Date.now(), true)}>{t('send.now')}</button>
        {[10, 20, 30, 60].map((m) => <button key={m} disabled={locked} onClick={() => run(Date.now() + m * 60000)}>{m === 60 ? t('schedule.oneHour') : `+${m}m`}</button>)}
      </div>
      <input type="datetime-local" className="schedule-date-input" aria-label={t('schedule.label')} disabled={locked} value={when} onChange={(e) => setWhen(e.target.value)} />
      <button className="schedule-submit-btn" disabled={locked || !(new Date(when) > Date.now())} onClick={() => run(new Date(when).getTime())}>{t('schedule.all')}</button>
    </div>}
    {config}
    {busy && <span role="status">{t('send.sending')}</span>}
  </div>;
}

function Toast({ toast, onGone }) {
  const { t } = usePrefs();
  const [exiting, setExiting] = useState(false);
  useEffect(() => {
    const out = setTimeout(() => setExiting(true), 4750);
    const end = setTimeout(() => onGone(toast.id), 5000);
    return () => { clearTimeout(out); clearTimeout(end); };
  }, []);
  return <div className={`toast tone-${toast.tone}${exiting ? ' is-exiting' : ''}`}><ToneIcon tone={toast.tone} /><span>{noticeText(t, toast)}</span></div>;
}

// A warning or result shown under "Write 3 options".
function ComposeAlert({ alert }) {
  const { t } = usePrefs();
  return <p className={`alert tone-${alert.tone}`}>
    <ToneIcon tone={alert.tone} /><span>{noticeText(t, alert)}</span>
  </p>;
}

export default function Dashboard() {
  const { t, lang, rail, setRail } = usePrefs();
  const collapsed = rail === 'collapsed';
  const [email, setEmail] = useState('');
  useEffect(() => { db().auth.getUser().then(({ data }) => setEmail(data.user?.email || '')); }, []);
  const [tab, setTab] = useState('Compose');
  const [gateway, setGateway] = useState('checking');
  async function checkGateway() {
    try {
      const d = await (await fetch('/api/whatsapp/status')).json();
      setGateway(d.connected ? 'connected' : d.reachable ? 'unlinked' : 'offline');
    } catch { setGateway('offline'); }
  }
  const [refreshing, setRefreshing] = useState(false);
  // Settings registers here so navigation can confirm before discarding edits.
  const settingsGuard = useRef(null);
  const profilesGuard = useRef(null);
  const signOut = async () => { await db().auth.signOut(); location.assign('/login'); };
  // setTimeout lets Settings drop its "unsaved" page-close warning first.
  const go = (next) => (next === 'signOut' ? setTimeout(signOut, 0) : setTab(next));
  const navigateToTab = (next) => {
    if (next === 'signOut' && !confirm(t('auth.confirmSignOut'))) return;
    for (const [page, guard, key] of [['Settings', settingsGuard, 'settings.confirmLeave'], ['Style Profiles', profilesGuard, 'profiles.confirmLeave']]) {
      if (tab !== page || next === page || !guard.current?.isDirty) continue;
      if (!confirm(t(key))) return;
      guard.current.discard();
    }
    go(next);
  };
  const [form, setForm] = useState({ profile: '', prompt: '', incoming: '', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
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
  const opener = useRef(null);
  useEffect(() => { if (!activeModal) opener.current?.focus(); checkGateway(); }, [activeModal]);
  // Typed input on these pages lives here so it survives switching tabs.
  const [contactsDraft, setContactsDraft] = useState({ form: { display_name: '', phone_e164: '', tags: '', notes: '' }, picked: '' });
  const [profilesDraft, setProfilesDraft] = useState({ name: '', tone: choices.tone[0] });
  const [trainingDraft, setTrainingDraft] = useState({ raw: '', me: '', profile: '', fileName: '', file: null, busy: false });
  const [toasts, setToasts] = useState([]);
  const [logsByPage, setLogsByPage] = useState({ Compose: [], Drafts: [], Contacts: [], 'Style Profiles': [] });
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const seq = useRef(0);
  // Shows a toast. Only Compose and Drafts keep logs. Safe to call from the polling timer.
  // page = null shows the toast without logging it.
  const say = (input, page = tabRef.current) => {
    if (!input || /AbortError/.test(String(input))) return;
    const entry = { ...notice(input), id: ++seq.current, time: Date.now() };
    if (['Compose', 'Drafts', 'Contacts', 'Style Profiles'].includes(page)) setLogsByPage((all) => ({ ...all, [page]: [entry, ...all[page]].slice(0, 200) }));
    setToasts((list) => [...list, entry].slice(-3));
    return entry;
  };
  const dropToast = (id) => setToasts((list) => list.filter((x) => x.id !== id));
  // The latest result shown under "Write 3 options".
  const [alert, setAlert] = useState(null);
  const compose = (input) => setAlert(say(input, 'Compose'));
  const [busy, setBusy] = useState(false);
  const [train, setTrain] = useState(true);
  const [contacts, setContacts] = useState([]);
  const [prefs, setPrefs] = useState({ country: 'ID', tone: 'Friendly', language: 'Indonesian', length: 'Short', emoji: 'A few' });
  const [phoneRows, setPhoneRows] = useState([{ id: 'phone-row-1', country: prefs.country, value: '' }]);
  // A new default country applies to the rows nothing has been typed in.
  useEffect(() => setPhoneRows((list) => list.map((r) => r.value || r.selected?.length ? r : { ...r, country: prefs.country })), [prefs.country]);
  const setPhoneRow = (id, patch) => setPhoneRows((list) => list.map((r) => r.id === id ? { ...r, ...patch } : r));
  const addPhoneRow = () => setPhoneRows((list) => [...list, { id: crypto.randomUUID(), country: prefs.country, value: '' }]);
  const removePhoneRow = (id) => setPhoneRows((list) => list.filter((r) => r.id !== id));
  const started = useRef(0);
  const names = Object.fromEntries(contacts.map((c) => [c.phone_e164, c.display_name]));
  const apply = ({ user_id, ...p }) => { setPrefs(p); const { country, ...rest } = p; setForm((f) => ({ ...f, ...rest })); };
  const loadContacts = async () => {
    const { data, error } = await db().from('contacts').select('*').order('display_name');
    if (error) say(error.message); else setContacts(data);
    load();
  };
  useEffect(() => {
    loadContacts();
    db().from('user_settings').select('*').maybeSingle().then(({ data, error }) => { if (error) say(error.message); else if (data) apply(data); });
  }, []);
  const [profiles, setProfiles] = useState([]);
  const tried = useRef(new Set());
  const loadProfiles = async () => {
    const { data, error } = await db().from('style_profiles').select('*').order('name');
    if (error) return say(error.message);
    setProfiles(data);
    setForm((f) => data.some((p) => p.id === f.profile) ? f : { ...f, profile: '' });
    load();
  };
  async function distill(id) {
    say('note.writingRules');
    try {
      const r = await fetch('/api/distill', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      const d = await r.json();
      say(r.ok ? { text: ['profiles.rewritten', { name: profiles.find((x) => x.id === id)?.name }], target: { kind: 'profile', id } } : d.error, 'Style Profiles');
      if (r.ok) loadProfiles();
    } catch { say('common.noServer'); }
  }
  useEffect(() => { loadProfiles(); }, []);
  useEffect(() => {
    const p = profiles.find((p) => !p.rules && !tried.current.has(p.id) && rows.filter((m) => m.style_profile_id === p.id && approved(m)).length >= 10);
    if (p) { tried.current.add(p.id); distill(p.id); }
  }, [rows, profiles]);
  const made = useRef({});
  // Messages last seen as scheduled, to report when the scheduler sends or drops one.
  const watched = useRef(new Set());
  const loadSeq = useRef(0);
  const [sendingIds, setSendingIds] = useState(() => new Set());
  const onSendStart = (id) => { watched.current.delete(id); setSendingIds((set) => new Set(set).add(id)); };
  const onSendComplete = (id) => setSendingIds((set) => { const next = new Set(set); next.delete(id); return next; });
  const landed = useRef(false);
  useEffect(() => {
    const refresh = () => {
      // Not while typing, so a poll cannot undo an edit in progress.
      if (!document.hidden && document.activeElement?.tagName !== 'TEXTAREA') load({ silent: true });
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const { phones, bad } = collectPhones(phoneRows);
  const composeCountry = phoneRows[0].country;
  const variables = useVariables ? headerVariables(variablesInput) : [];
  const table = useVariables ? parseCsv(variablesInput) : [];
  const tableActive = table.length > 0;
  const { detectedCountry, people } = analyzeTableRecipients(table, text, composeCountry, names);
  const validPeople = people.filter((r) => !r.problem);
  const hasPhoneCol = useVariables && hasPhoneHeader(variablesInput);
  const phoneOff = tableActive || hasPhoneCol;
  // AI only gets variables that a valid table can actually fill.
  const aiVariables = hasPhoneCol && table.length <= MAX_ROWS && validPeople.length
    ? variables.filter((v) => validPeople.some((p) => p.data[v.toLowerCase()])) : [];
  const noColumn = tableActive ? placeholders(text).filter((v) => !(v in table[0])) : [];
  const unfilled = tableActive ? [] : placeholders(text);
  const targets = tableActive
    ? validPeople.map((r) => ({ phone: r.phone, text: r.text, generated: fill(original, r.data).text, data: r.data }))
    : phones.map((phone) => ({ phone, text, generated: original }));
  const profile = profiles.find((p) => p.id === form.profile);
  const tone = profile?.default_tone || form.tone;
  const setField = (k, value) => setForm((f) => ({ ...f, [k]: value }));
  const field = (k, label) => ({ id: `compose-${k}`, value: form[k], 'aria-label': label, onChange: (e) => { started.current ||= Date.now(); setForm({ ...form, [k]: e.target.value }); } });

  async function load({ silent = false } = {}) {
    const call = ++loadSeq.current;
    const report = (key, id) => say({ text: [key, { id: shortId(id) }], target: { kind: 'message', id } }, 'Drafts');
    // First mark any scheduled message whose time passed without sending, so the list read below is current.
    // The filters mean only one of several overlapping loads gets, and reports, each message.
    const { data: gone, error: failed } = await db().from('messages').update({ status: 'unscheduled', send_error: TIMEFRAME_ERROR })
      .eq('status', 'scheduled').lt('scheduled_at', new Date(Date.now() - GRACE_WINDOW_MS).toISOString()).select('id');
    const quiet = (e) => silent && /fetch|Load failed|Network|Abort/i.test(e.message);
    if (failed && !quiet(failed) && call === loadSeq.current) say(failed.message, 'Drafts');
    for (const { id } of gone || []) {
      watched.current.delete(id);
      report('note.unscheduled', id);
    }
    const { data, error } = await db().from('messages').select('id, phone_e164, prompt_input, generated_text, final_text, status, use_for_training, imported, style_profile_id, created_at, opened_at, sent_at, dispatched_at, compose_duration_ms, scheduled_at, wa_message_id, send_error, batch_id, batch_pos, template_text, variable_columns, variable_data').order('created_at', { ascending: false });
    // An older answer that arrives late must not overwrite a newer one.
    if (call !== loadSeq.current) return;
    if (error) return quiet(error) ? undefined : say(error.message);
    for (const m of data) {
      if (m.status === 'scheduled') watched.current.add(m.id);
      // While the scheduler is sending, the row reads as a draft for a moment: keep watching.
      else if (watched.current.has(m.id) && m.send_error !== 'sending') {
        watched.current.delete(m.id);
        if (m.status === 'sent') report('note.sent', m.id);
        if (m.status === 'unscheduled') report('note.unscheduled', m.id);
      }
    }
    setRows(data);
    if (!landed.current) { landed.current = true; if (!data.length) setTab('Guide'); }
  }

  async function generate() {
    setAlert(null);
    warnings.forEach((w) => say(w, 'Compose'));
    if (!form.prompt.trim()) return compose({ tone: 'warning', field: 'field.prompt', text: 'Write what the message should say.' });
    setOptions([]); setEditedOptions([]); setActiveIdx(0); made.current = {};
    setBusy(true);
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, tone, phone: !phoneOff && phones.length === 1 ? phones[0] : null, variables: aiVariables.length ? aiVariables : undefined }) });
      const d = await r.json();
      if (!r.ok) return compose(d.error);
      setOptions(d.options); setEditedOptions(d.options);
    } catch { compose('common.noServer'); }
    finally { setBusy(false); }
  }
  const updateActiveText = (value) => setEditedOptions((prev) => prev.map((item, i) => (i === activeIdx ? value : item)));
  const resetActiveOption = () => updateActiveText(original);

  function resetFile() {
    setFileName('');
    if (csvInput.current) csvInput.current.value = '';
  }
  const toggleVariables = () => {
    if (useVariables) { setUseCsv(false); setVariablesInput(''); resetFile(); }
    setUseVariables(!useVariables);
  };
  const toggleCsv = () => {
    if (useCsv) { if (fileName) setVariablesInput(''); resetFile(); }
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
    setAlert(null);
    warnings.forEach((w) => say(w, 'Compose'));
    if (!targets.length) return compose({ field: tableActive ? 'field.variableTable' : 'field.numbers', text: 'compose.needNumber' });
    if (isDuplicateDraft(rows, targets)) return compose('note.already');
    const fresh = targets;
    setSaving(true);
    const batchId = fresh.length > 1 ? crypto.randomUUID() : null;
    const { data, error } = await db().from('messages').insert(fresh.map((x, i) => ({
      batch_id: batchId, batch_pos: batchId ? i : null,
      phone_e164: x.phone, prompt_input: form.prompt, incoming_context: form.incoming,
      generated_text: x.generated, final_text: x.text, status: 'draft', use_for_training: train, style_profile_id: form.profile || null,
      // Kept so the draft's variable table can be edited later. The phone number is not part of it.
      template_text: tableActive ? text : null, variable_columns: tableActive ? variables : null, variable_data: tableActive ? stripPhoneFromData(x.data) : null,
      compose_duration_ms: started.current ? Math.min(Date.now() - started.current, 2000000000) : null }))).select('id, phone_e164, final_text');
    data?.forEach((m) => { made.current[m.phone_e164 + m.final_text] = m.id; });
    if (!error) started.current = 0;
    setSaving(false);
    compose(error ? error.message : fresh.length === 1 ? { text: 'note.draftSaved', target: { kind: 'message', id: data[0].id } }
      : { text: ['note.batchSaved', { n: fresh.length }], target: { kind: 'batch', id: batchId } });
    load();
  }
  // Updates the rows, or deletes them when there is no patch. A patch can also be a function of the row id.
  async function changeMany(ids, patch) {
    const of = typeof patch === 'function' ? patch : () => patch;
    const first = patch && of(ids[0]);
    // What the user does here is reported here, not again by the next poll.
    if (!patch || first.status) ids.forEach((id) => watched.current.delete(id));
    if (patch) setRows((list) => list.map((r) => ids.includes(r.id) ? { ...r, ...of(r.id) } : r));
    // One request for all the rows that get the same change.
    const groups = new Map();
    if (patch) for (const id of ids) { const same = JSON.stringify(of(id)); groups.set(same, [...(groups.get(same) || []), id]); }
    const q = () => db().from('messages');
    const results = await Promise.all(patch ? [...groups.values()].map((list) => q().update(of(list[0])).in('id', list)) : [q().delete().in('id', ids)]);
    const error = results.find((r) => r.error)?.error;
    const key = !patch ? 'note.deleted' : first.status === 'sent' ? 'note.sent' : first.status === 'draft' ? 'note.markedDraft' : 'final_text' in first ? 'note.edited' : null;
    if (error) say(error.message, 'Drafts');
    else if (key) ids.forEach((id) => say({ text: [key, { id: shortId(id) }], ...(patch && { target: { kind: 'message', id } }) }, 'Drafts'));
    load();
    return !error;
  }
  const change = (id, patch) => changeMany([id], patch);
  const own = rows.filter((m) => !m.imported);
  // A contact picked with "Show messages" stays picked even with no messages yet.
  const numbers = [...new Set([...own.map((m) => m.phone_e164), ...contacts.filter((c) => c.phone_e164 === phoneFilter).map((c) => c.phone_e164)])];
  // A filter whose number or profile has since gone falls back to All.
  const byPhone = numbers.includes(phoneFilter) ? phoneFilter : 'all';
  const byProfile = profiles.some((p) => p.id === profileFilter) ? profileFilter : 'all';
  // A batch shows if at least one of its messages matches each filter.
  const shown = groupDrafts(own).filter((g) => (filter === 'all' || g.items.some((m) => m.status === filter))
    && (byPhone === 'all' || g.items.some((m) => m.phone_e164 === byPhone))
    && (byProfile === 'all' || g.items.some((m) => m.style_profile_id === byProfile)));
  const showMessages = ({ phone = 'all', profile = 'all', status = 'all' }) => {
    setFilter(status); setPhoneFilter(phone); setProfileFilter(profile);
    navigateToTab('Drafts');
  };
  // A message in a batch opens the whole batch.
  const openMessage = (id, source) => {
    const m = rows.find((x) => x.id === id);
    const whole = m?.batch_id && !m.imported && batchItems(rows, m.batch_id).length > 1;
    setActiveModal(whole ? { type: 'batch', batchId: m.batch_id, focusId: id, source } : { type: 'single', id, source });
    return whole;
  };
  // The entry a log click scrolls to and lights up for a moment.
  const [highlight, setHighlight] = useState(null);
  useEffect(() => {
    if (!highlight) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`${highlight.kind}-${highlight.id}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    const timer = setTimeout(() => setHighlight(null), 2000);
    return () => clearTimeout(timer);
  }, [highlight]);
  function onClickLog({ target: { kind, id } }, button) {
    const gone = () => say('logs.itemUnavailable', null);
    if (kind === 'message' || kind === 'batch') {
      const found = kind === 'batch' ? batchItems(rows, id).length : rows.some((r) => r.id === id && !r.imported);
      if (!found) return gone();
      if (tab === 'Overview' || tab === 'Compose') navigateToTab('Drafts');
      opener.current = button;
      if (kind === 'batch') setActiveModal({ type: 'batch', batchId: id, source: 'Drafts' });
      else if (openMessage(id, 'Drafts')) setHighlight({ kind: 'recipient', id });
      return;
    }
    if (!(kind === 'contact' ? contacts : profiles).some((x) => x.id === id)) return gone();
    const page = kind === 'contact' ? 'Contacts' : 'Style Profiles';
    if (tab !== page) navigateToTab(page);
    setHighlight({ kind, id });
  }
  const highlighted = (kind) => highlight?.kind === kind ? highlight.id : null;
  const modalItems = !activeModal ? []
    : activeModal.type === 'batch' ? batchItems(rows, activeModal.batchId)
    : rows.filter((m) => m.id === activeModal.id);
  // Never leave the page locked behind a pop-up whose messages are gone.
  useEffect(() => { if (activeModal && !modalItems.length) setActiveModal(null); }, [activeModal, modalItems.length]);
  const modalBatch = modalItems[0]?.batch_id;
  const hasLogs = ['Overview', 'Compose', 'Drafts', 'Contacts', 'Style Profiles'].includes(tab);
  const hasRightPanel = hasLogs || tab === 'Training Data';
  const pageLogs = tab === 'Overview' ? Object.values(logsByPage).flat().sort((a, b) => b.id - a.id) : logsByPage[tab] || [];
  const clearLogs = () => setLogsByPage((all) => tab === 'Overview'
    ? Object.fromEntries(Object.keys(all).map((page) => [page, []]))
    : { ...all, [tab]: [] });
  const warn = (field, text) => ({ tone: 'warning', field, text });
  const warnings = [
    ...(phoneOff ? [] : bad.map(({ row, list: wrong }) => warn(row > 1 ? ['field.numbersN', { n: row }] : 'field.numbers', ['compose.badNumbers', { list: wrong.join(', ') }]))),
    useVariables && (variablesInput.trim() || fileName) && !tableActive && warn('field.variableTable', 'compose.csvEmpty'),
    tableActive && !('phone' in table[0]) && warn('field.variableTable', 'compose.needPhone'),
    table.length > MAX_ROWS && warn(fileName ? 'field.csv' : 'field.variableTable', ['compose.csvLimit', { n: table.length }]),
    noColumn.length > 0 && warn('field.variableTable', ['compose.missingColumns', { list: braced(noColumn) }]),
    ...(tableActive ? people.filter((r) => r.problem).map((r) => warn('field.variableTable', ['compose.row', { n: r.line, problem: t(`compose.${r.problem}`, { fields: r.missing.join(', '), dial: r.dial }) }])) : []),
    options.length > 0 && unfilled.length > 0 && warn('field.insertVariable', ['compose.unfilled', { list: braced(unfilled) }]),
  ].filter(Boolean);
  // A result is dropped once what it complained about is fixed.
  const fixed = alert && ((alert.field === 'field.prompt' && form.prompt.trim()) || (alert.msg === 'compose.needNumber' && targets.length));
  const alerts = [...warnings.map(notice), ...(alert && !fixed ? [alert] : [])];
  const placed = ['field.prompt', 'field.numbers', 'field.numbersN', 'field.variableTable', 'field.csv', 'field.insertVariable'];
  const under = (...fields) => alerts.filter((a) => fields.includes([].concat(a.field)[0])).map((a, i) => <ComposeAlert key={i} alert={a} />);
  const day = (m) => formatDate(m.created_at, lang);
  const ordered = sort === 'desc' ? shown : [...shown].reverse();

  return <>
    <div role="status" aria-live="polite" className="toast-stack">{toasts.map((x) => <Toast key={x.id} toast={x} onGone={dropToast} />)}</div>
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
        <GatewayStatus state={gateway} onRefresh={() => { setGateway('checking'); checkGateway(); }} />
        <nav aria-label={t('nav.main')}>
          {Object.entries(groups).map(([group, pages]) => <Fragment key={group}>
            <p className="nav-group-label"><span className="label">{t(`group.${group}`)}</span></p>
            {pages.map((p) => <button key={p} className="nav-item" title={collapsed ? t(`page.${p}`) : undefined} aria-current={tab === p ? 'page' : undefined} onClick={() => {
              navigateToTab(p);
              if (window.matchMedia('(max-width: 700px)').matches) setRail('collapsed');
            }}>
              <Icon name={p} /><span className="label">{t(`page.${p}`)}</span>
            </button>)}
          </Fragment>)}
          <button className="nav-item" title={collapsed ? t('nav.signOut') : undefined} onClick={() => navigateToTab('signOut')}>
            <Icon name="signOut" /><span className="label">{t('nav.signOut')}</span>
          </button>
        </nav>
      </aside>
    <div key={tab} className={`page-content${hasRightPanel ? ' has-right-panel' : ''}`}>
    <main tabIndex={-1} className={[hasLogs && 'is-compose', tab === 'Style Profiles' && 'is-profiles'].filter(Boolean).join(' ') || undefined}>
      <SetupBanner tab={tab} go={navigateToTab} />
      <PageHeader key={tab} page={tab} action={tab === 'Drafts' && <button type="button" className="btn-secondary drafts-refresh-btn" disabled={refreshing}
        onClick={async () => { setRefreshing(true); try { await load(); } finally { setRefreshing(false); } }}>
        <Icon name="refresh" />{t(refreshing ? 'drafts.refreshing' : 'drafts.refresh')}</button>} />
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
        <div className="phone-rows-stack">
          {phoneRows.map((row, i) => <div className="phone-row" key={row.id}>
            <div className="field-head">
              <label htmlFor={`compose-numbers-${row.id}`}>{t('compose.numbersLabel')}{i > 0 && ` #${i + 1}`} {i === 0 && !phoneOff && <span className="req-star" aria-hidden="true">*</span>}</label>
              {i === 0
                ? <ResetButton disabled={!row.value && !row.selected?.length} onReset={() => setPhoneRow(row.id, { value: '', selected: [] })} />
                : <button type="button" className="phone-row-remove" onClick={() => removePhoneRow(row.id)}>× {t('compose.removePhones')}</button>}
            </div>
            <PhoneInput id={`compose-numbers-${row.id}`} country={row.country} onCountryChange={(country) => setPhoneRow(row.id, { country })}
              contacts={contacts} selected={row.selected}
              locked={!!row.selected?.length || isCountryLocked(row.value)}
              onPick={(c) => { started.current ||= Date.now(); setPhoneRow(row.id, { selected: [...(row.selected || []), c],
                ...(!row.selected?.length && { country: detectCountryFromE164(c.phone_e164) || row.country }) }); }}
              onRemove={(phone) => setPhoneRow(row.id, { selected: row.selected.filter((c) => c.phone_e164 !== phone) })}
              disabled={phoneOff} placeholder={t('compose.numbers')} aria-label={`${t('compose.numbers')}${i > 0 ? ` #${i + 1}` : ''}`}
              value={row.value} onChange={(e) => { started.current ||= Date.now(); setPhoneRow(row.id, { value: e.target.value }); }} />
            <p className="hint">{phoneOff ? t('compose.csvWins') : t('compose.numbersHint', getPhoneFormatExamples(row.country))}</p>
          </div>)}
          <button type="button" className="btn-secondary add-phones" disabled={phoneOff} onClick={addPhoneRow}>+ {t('compose.addPhones')}</button>
        </div>
        {under('field.numbers', 'field.numbersN')}
        <div className="field-head">
          <label htmlFor="compose-prompt">{t('common.goal')} <span className="req-star" aria-hidden="true">*</span></label>
          <ResetButton disabled={!form.prompt} onReset={() => setField('prompt', '')} />
        </div>
        <p><textarea rows="3" aria-required="true" {...field('prompt', t('common.goal'))} /></p>
        {under('field.prompt')}
        {useVariables && <>
          <div className="field-head">
            <label htmlFor="compose-variables">{t('compose.variables')}</label>
            <ResetButton disabled={!variablesInput && !fileName} onReset={() => { setVariablesInput(''); resetFile(); }} />
          </div>
          <p><textarea id="compose-variables" rows="5" spellCheck="false" placeholder={'phone,name,company\n0812-3456-7890,Sari,Toko Maju'} value={variablesInput}
            onChange={(e) => { started.current ||= Date.now(); setVariablesInput(e.target.value); }} /></p>
          <p className="hint">{t('compose.variablesHint')}{useCsv && ` ${t('compose.variablesCsvHint')}`}</p>
          {under('field.variableTable', 'field.csv')}
          {tableActive && <div role="status" className="var-table-status">
            {detectedCountry && <p className="hint var-table-note">{t('compose.currentCountryCode', { dial: `+${detectedCountry.dial}` })}</p>}
            <p className="hint var-table-note">{t('compose.validRecipients', { list: formatValidRecipients(validPeople, t) })}</p>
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
        <div className="compose-alerts">{alerts.filter((a) => a.tone !== 'success' && !placed.includes([].concat(a.field)[0])).map((a, i) => <ComposeAlert key={i} alert={a} />)}</div>
        {options.length > 0 && <>
          <div className="segmented options-slider" style={{ '--count': options.length, '--active': activeIdx }}>
            {options.map((o, i) => <button key={i} type="button" aria-pressed={activeIdx === i} onClick={() => setActiveIdx(i)}>{t('compose.option', { n: i + 1 })}</button>)}
          </div>
          <div className="compose-compare-grid">
            <div className="compose-compare-label">
              <span>{t('common.edit')} <span className="req-star" aria-hidden="true">*</span></span>
              <ResetButton disabled={text === original} onReset={resetActiveOption} />
            </div>
            <div className="compose-edit-wrap">
              <textarea aria-required="true" aria-label={t('compose.message')} value={text} onChange={(e) => updateActiveText(e.target.value)} />
            </div>
            {!text.trim() && <ComposeAlert alert={{ tone: 'warning', msg: 'compose.emptyMessage' }} />}
            {under('field.insertVariable')}
            <span className="compose-compare-label">{t('compose.preview')}</span>
            <div className="bubble"><div className="preview">{format(text)}</div></div>
          </div>
          <div className="compose-save-row">
            <button type="button" disabled={saving || !text.trim()} onClick={save}>{t('common.save')}</button>
            <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> {t('common.useForTraining')}</label>
          </div>
        </>}
      </> : tab === 'Drafts' ? <>
        <div className="drafts-filters">
          <label>{t('drafts.filterStatus')}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['all', 'draft', 'scheduled', 'sent', 'unscheduled'].map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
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
        {!own.length ? <p><span>{t('drafts.empty')}</span><button className="inline-action" onClick={() => navigateToTab('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>
          : !shown.length && <p>{t('drafts.noMatch')}</p>}
        {ordered.map((g, i) => <Fragment key={g.key}>
          {(!i || day(ordered[i - 1]) !== day(g)) && <div className="drafts-date-divider">{day(g)}</div>}
          <button type="button" className="bubble draft-clickable" aria-haspopup="dialog"
          onClick={(e) => { opener.current = e.currentTarget; setActiveModal(g.isBatch ? { type: 'batch', batchId: g.batchId, source: 'Drafts' } : { type: 'single', id: g.items[0].id, source: 'Drafts' }); }}>
          <span className="draft-top"><span className="bubble-time">{t('drafts.madeOn', { time: formatTime(g.created_at, lang) })}</span><span className="message-id">{formatBatchIds(g.items, t)}</span></span>
          <span className="preview">{format(g.items[0].final_text)}</span>
          <span className="draft-meta">
            <span>{g.isBatch ? formatBatchRecipients(g.items, names, t) : <>{formatContact(names[g.items[0].phone_e164], g.items[0].phone_e164)}</>}</span>
            {g.isBatch ? <BatchStatus items={g.items} /> : <b className={`status-pill is-${g.items[0].status}`}>{t(`status.${g.items[0].status}`)}</b>}
          </span>
        </button>
        </Fragment>)}
      </> : tab === 'Contacts' ? <Contacts highlightId={highlighted('contact')} draft={contactsDraft} setDraft={setContactsDraft} contacts={contacts} country={prefs.country} reload={loadContacts} say={say} go={navigateToTab} onShowMessages={(c) => showMessages({ phone: c.phone_e164 })} />
      : tab === 'Settings' ? <Settings values={prefs} choices={choices} onSaved={apply} say={say} guard={settingsGuard} />
      : tab === 'Style Profiles' ? <Profiles guard={profilesGuard} highlightId={highlighted('profile')} draft={profilesDraft} setDraft={setProfilesDraft} profiles={profiles} messages={rows} tones={choices.tone} go={navigateToTab} reload={loadProfiles} distill={distill} say={say} onShowMessages={(id) => showMessages({ profile: id })} />
      : tab === 'Training Data' ? <Training draft={trainingDraft} setDraft={setTrainingDraft} messages={rows} profiles={profiles} reload={load} say={say} />
      : tab === 'Guide' ? <Guide go={navigateToTab} />
      : <Overview messages={rows} contacts={contacts} profiles={profiles} gateway={gateway} onRefresh={() => { setGateway('checking'); checkGateway(); }} go={navigateToTab} onShowStatus={(status) => showMessages({ status })} />}
    </main>
    {hasLogs && <details className="right-panel logs-panel" open>
      <summary className="logs-summary">
        <span className="logs-summary-title">{t('logs.title')}</span>
        {/* Inside the summary so it stays visible when folded; the click must not fold the panel. */}
        <button type="button" className="logs-clear" disabled={!pageLogs.length} onClick={(e) => { e.preventDefault(); e.stopPropagation(); clearLogs(); }}>
          {t(tab === 'Overview' ? 'logs.clearAll' : 'logs.clear')}
        </button>
      </summary>
      <p className="hint">{t(tab === 'Overview' ? 'logs.descriptionAll' : 'logs.description')}</p>
      {!pageLogs.length ? <p className="logs-empty">{t('logs.empty')}</p> : <ol>{pageLogs.map((x) => {
        const entry = <><time>{formatTime(x.time, lang)}</time><span className="log-line"><ToneIcon tone={x.tone} /><span>{noticeText(t, x)}</span></span></>;
        return <li key={x.id} className={`tone-${x.tone}`}>
          {x.target ? <button type="button" className="log-item-btn" onClick={(e) => onClickLog(x, e.currentTarget)}>{entry}</button> : <span className="log-item-btn is-static">{entry}</span>}
        </li>;
      })}</ol>}
    </details>}
    {tab === 'Training Data' && <TrainingSavedPanel messages={rows} change={change} go={navigateToTab}
      onOpenMessage={(id, el) => { opener.current = el; openMessage(id, 'Training Data'); }} />}
    </div>
    </div>
    {modalItems.length > 0 && <DraftModal key={activeModal.batchId || activeModal.id} focusId={activeModal.focusId} highlightId={highlighted('recipient')} items={modalItems} names={names} profiles={profiles}
      siblings={modalBatch ? batchItems(rows, modalBatch) : modalItems} rows={rows}
      sendingIds={sendingIds} onSendStart={onSendStart} onSendComplete={onSendComplete}
      say={(msg) => say(msg, 'Drafts')} changeMany={changeMany}
      reload={(id) => { watched.current.delete(id); load(); }} onClose={() => setActiveModal(null)}
      gatewayOffline={gateway === 'offline' || gateway === 'unlinked'} onGatewayOffline={() => setGateway('offline')} />}
  </>;
}
