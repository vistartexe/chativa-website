'use client';
import { useRef } from 'react';
import { db } from '../lib/supabase';
import { approved, mask } from '../lib/wa';
import { parseChat, anonymize, buildTrainingTemplate } from '../lib/chat';
import { usePrefs } from './PrefsProvider';
import { InfoTip } from './Icons';
import { shortId } from '../lib/notice';
import ResetButton from './ResetButton';

export default function Training({ draft, setDraft, messages, profiles, reload, say }) {
  const { t, lang } = usePrefs();
  const { raw, me, profile, fileName, busy } = draft;
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const fileInput = useRef(null);
  // The browser empties a file input when the page is left, so put the chosen file back.
  const attach = (el) => {
    fileInput.current = el;
    if (!el || !draft.file || el.files.length) return;
    const list = new DataTransfer();
    list.items.add(draft.file);
    el.files = list.files;
  };
  const clearFile = () => {
    if (fileInput.current) fileInput.current.value = '';
    set({ file: null, fileName: '', raw: '', me: '' });
  };
  async function loadFile(e) {
    const file = e.target.files[0];
    if (file) set({ file, fileName: file.name, raw: await file.text(), me: '' });
  }
  function downloadTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buildTrainingTemplate(lang)], { type: 'text/plain;charset=utf-8' }));
    a.download = 'chativa-training-template.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }
  const chat = parseChat(raw);
  const senders = [...new Set(chat.map((m) => m.sender))];
  // Text without chat timestamps counts as your own messages, split on blank lines.
  const mine = chat.length ? chat.filter((m) => m.sender === me).map((m) => m.text) : raw.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  // Other people in the chat, e-mail addresses and phone numbers are still masked.
  const others = senders.filter((s) => s !== me);
  const clean = mine.slice(-300).map((s) => anonymize(s, others));

  async function add() {
    set({ busy: true });
    // Old dates keep imports behind your real messages.
    const base = Date.UTC(2000, 0, 1);
    const { error } = await db().from('messages').insert(clean.map((text, i) => ({
      phone_e164: '', prompt_input: 'Imported', generated_text: text, final_text: text, status: 'sent',
      imported: true, style_profile_id: profile, created_at: new Date(base + i * 1000).toISOString() })));
    set({ busy: false });
    if (error) return say(error.message);
    clearFile(); say(['training.imported', { n: clean.length }]); reload();
  }
  function download() {
    const lines = messages.filter((m) => approved(m) && !m.imported)
      .map((m) => JSON.stringify({ prompt: mask(m.prompt_input), completion: mask(m.final_text) }));
    if (!lines.length) return say('training.nothingToExport');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'application/jsonl' }));
    a.download = 'chativa-training.jsonl';
    a.click();
  }
  return <>
    <div className="field-head">
      <label htmlFor="training-file">{t('training.file')}</label>
      <ResetButton disabled={!fileName && !raw} onReset={clearFile} />
    </div>
    <div className="compose-csv-row training-file-row">
      <input id="training-file" ref={attach} className="file-input" type="file" accept=".txt,text/plain" onChange={loadFile} />
      <button type="button" onClick={downloadTemplate}>{t('training.downloadTemplate')}</button>
    </div>
    <div className="compose-or-divider"><span>{t('common.or')}</span></div>
    <div className="field-head">
      <label htmlFor="training-raw">{t('training.text')} {!fileName && <span className="req-star" aria-hidden="true">*</span>}</label>
      <ResetButton disabled={!raw} onReset={() => set({ raw: '', me: '' })} />
    </div>
    <p><textarea id="training-raw" aria-required={!fileName} rows="5" placeholder={t('training.textPlaceholder')} value={raw} onChange={(e) => set({ raw: e.target.value })} /></p>
    {senders.length > 0 && <p><label className="field-label">{t('training.yourName')}
      <select value={me} onChange={(e) => set({ me: e.target.value })}>
        <option value="">{t('training.whichName')}</option>{senders.map((s) => <option key={s}>{s}</option>)}
      </select>
    </label></p>}
    <p><label className="field-label">{t('training.importProfile')}
      <select value={profile} onChange={(e) => set({ profile: e.target.value })}>
        <option value="">{t(profiles.length ? 'training.chooseProfile' : 'training.addProfile')}</option>
        {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label></p>
    {clean.length > 0 && <>
      <p>{t(mine.length > 300 ? 'training.readyLatest' : 'training.ready', { n: clean.length })}</p>
      {clean.slice(-3).map((s, i) => <div className="bubble" key={i} style={{ whiteSpace: 'pre-wrap' }}>{s}</div>)}
    </>}
    <div className="row">
      <button disabled={busy || !clean.length || !profile} onClick={add}>{t('training.import')}</button>
      <span className="has-tip"><button onClick={download}>{t('training.export')}</button></span>
    </div>
    <p className="has-tip training-export-note">{t('training.exportNote')} <InfoTip text={t('training.exportInfo')} /></p>
  </>;
}

// The right-hand panel of the Training Data page.
export function TrainingSavedPanel({ messages, change, go, onOpenMessage }) {
  const { t } = usePrefs();
  return <details className="right-panel saved-panel" aria-label={t('training.saved')} open>
    <summary>{t('training.saved')}</summary>
    <div className="saved-panel-body">
      <p className="hint saved-panel-description">{t('training.untick')}</p>
      <div className="saved-panel-scroll">
        {!messages.length && <p className="saved-panel-empty"><span>{t('training.empty')}</span><button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
        {messages.slice(0, 200).map((m) => {
          const status = m.imported ? 'imported' : m.status;
          return <div className="training-row" key={m.id}>
            <input type="checkbox" aria-label={t('common.useForTraining')} checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} />
            <button type="button" className="training-msg-link" aria-haspopup="dialog" onClick={(e) => onOpenMessage(m.id, e.currentTarget)}>{m.final_text}</button>
            <span className="message-id training-msg-id">#{shortId(m.id)}</span>
            <span className={`status-pill is-${status}`}>{t(`status.${status}`)}</span>
          </div>;
        })}
      </div>
    </div>
  </details>;
}
