'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { approved, mask } from '../lib/wa';
import { parseChat, anonymize } from '../lib/chat';
import { usePrefs } from './PrefsProvider';

export default function Training({ messages, profiles, change, reload, say, go, onOpenMessage }) {
  const { t } = usePrefs();
  const [raw, setRaw] = useState('');
  const [me, setMe] = useState('');
  const [hide, setHide] = useState('');
  const [profile, setProfile] = useState('');
  const [busy, setBusy] = useState(false);
  const chat = parseChat(raw);
  const senders = [...new Set(chat.map((m) => m.sender))];
  // Text without chat timestamps counts as your own messages, split on blank lines.
  const mine = chat.length ? chat.filter((m) => m.sender === me).map((m) => m.text) : raw.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const names = [...senders.filter((s) => s !== me), ...hide.split(',')];
  const clean = mine.slice(-300).map((s) => anonymize(s, names));

  async function add() {
    setBusy(true);
    // Old dates keep imports behind your real messages.
    const base = Date.UTC(2000, 0, 1);
    const { error } = await db().from('messages').insert(clean.map((text, i) => ({
      phone_e164: '', prompt_input: 'Imported', generated_text: text, final_text: text, status: 'sent',
      imported: true, style_profile_id: profile, created_at: new Date(base + i * 1000).toISOString() })));
    setBusy(false);
    if (error) return say(error.message);
    setRaw(''); say(['training.imported', { n: clean.length }]); reload();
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
    <p><input type="file" accept=".txt" aria-label={t('training.file')} onChange={async (e) => { const f = e.target.files[0]; if (f) { setRaw(await f.text()); setMe(''); } }} /></p>
    <p><textarea rows="5" aria-label={t('training.text')} placeholder={t('training.textPlaceholder')} value={raw} onChange={(e) => setRaw(e.target.value)} /></p>
    {senders.length > 0 && <p><label className="field-label">{t('training.yourName')}
      <select value={me} onChange={(e) => setMe(e.target.value)}>
        <option value="">{t('training.whichName')}</option>{senders.map((s) => <option key={s}>{s}</option>)}
      </select>
    </label></p>}
    <p><input aria-label={t('training.hideLabel')} placeholder={t('training.hidePlaceholder')} value={hide} onChange={(e) => setHide(e.target.value)} /></p>
    <p><label className="field-label">{t('training.importProfile')}
      <select value={profile} onChange={(e) => setProfile(e.target.value)}>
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
      <button onClick={download}>{t('training.export')}</button>
    </div>
    <p>{t('training.exportNote')}</p>
    <h3>{t('training.saved')}</h3>
    <p className="hint">{t('training.untick')}</p>
    {!messages.length && <p>{t('training.empty')} <button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {messages.slice(0, 200).map((m) => <div className="training-row" key={m.id}>
      <input type="checkbox" aria-label={t('common.useForTraining')} checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} />
      <button type="button" className="training-msg-link" aria-haspopup="dialog" onClick={(e) => onOpenMessage(m.id, e.currentTarget)}>{m.final_text}</button>
      {m.imported && <button onClick={() => change(m.id)}>{t('common.delete')}</button>}
      <span className={`status-pill is-${m.status}`}>{t(`status.${m.status}`)}</span>
    </div>)}
  </>;
}
