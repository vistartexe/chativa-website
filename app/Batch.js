'use client';
import { useRef, useState } from 'react';
import { db } from '../lib/supabase';
import { normalize } from '../lib/wa';
import { parseCsv, fill } from '../lib/batch';
import { usePrefs } from './PrefsProvider';

export default function Batch({ prefs, profiles, names, Send, reload, say }) {
  const { t } = usePrefs();
  const [csv, setCsv] = useState('');
  const [prompt, setPrompt] = useState('');
  const [profile, setProfile] = useState('');
  const [template, setTemplate] = useState('');
  const [train, setTrain] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = useRef(new Map());
  const all = parseCsv(csv);
  const seen = new Set();
  const rows = all.slice(0, 100).map((row, i) => {
    const phone = normalize(row.phone || '', prefs.country);
    const { text, missing } = fill(template, { ...row, name: row.name || names[phone] });
    const problem = !phone ? t('batch.badPhone') : seen.has(phone) ? t('batch.duplicate') : missing.length ? t('batch.missing', { fields: missing.join(', ') }) : '';
    seen.add(phone);
    return { line: i + 2, phone, text, problem };
  });
  const ready = template.trim() ? rows.filter((r) => !r.problem) : [];

  async function draft() {
    setBusy(true); say('');
    try {
      const { country, ...style } = prefs;
      const tone = profiles.find((p) => p.id === profile)?.default_tone || style.tone;
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...style, tone, profile, prompt: `${prompt}\nAddress the recipient as {{name}}.` }) });
      const d = await r.json();
      if (!r.ok) say(d.error); else setTemplate(d.options[0] || '');
    } catch { say('common.noServer'); }
    finally { setBusy(false); }
  }
  async function save(list, status) {
    if (status === 'opened') for (const r of list.filter((x) => saved.current.has(x.phone + x.text))) {
      await db().from('messages').update({ status }).eq('phone_e164', r.phone).eq('final_text', r.text).in('status', ['draft', 'ready']);
    }
    const fresh = list.filter((r) => !saved.current.has(r.phone + r.text));
    if (!fresh.length) { reload(); return say('batch.already'); }
    fresh.forEach((r) => saved.current.set(r.phone + r.text, null));
    const { data, error } = await db().from('messages').insert(fresh.map((r) => ({
      phone_e164: r.phone, prompt_input: prompt || 'Batch', generated_text: '', final_text: r.text,
      status, use_for_training: train, style_profile_id: profile || null }))).select('id, phone_e164, final_text');
    data?.forEach((m) => saved.current.set(m.phone_e164 + m.final_text, m.id));
    if (error) fresh.forEach((r) => saved.current.delete(r.phone + r.text));
    say(error ? error.message : ['batch.saved', { n: fresh.length }]);
    reload();
  }
  function downloadTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['phone,name,company\n0812-3456-7890,Sari,Toko Maju\n'], { type: 'text/csv' }));
    a.download = 'chativa-batch-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }
  return <>
    <div className="row">
      <input className="file-input" type="file" accept=".csv" aria-label={t('batch.file')} onChange={async (e) => { const f = e.target.files[0]; if (f) setCsv(await f.text()); }} />
      <button type="button" onClick={downloadTemplate}>{t('batch.downloadTemplate')}</button>
    </div>
    <div className="divider-or"><span>{t('common.or')}</span></div>
    <p><textarea rows="5" aria-label={t('batch.recipients')} placeholder={'{{phone}},{{name}},{{company}}\n0812-3456-7890,Sari,Toko Maju'} value={csv} onChange={(e) => setCsv(e.target.value)} /></p>
    {all.length > 0 && all[0].phone === undefined && <p>{t('batch.needPhone')}</p>}
    {all.length > 100 && <p>{t('batch.limit', { n: all.length })}</p>}
    <p className="hint">{t('batch.hint')}</p>
    <p><input aria-label={t('batch.goal')} placeholder={t('common.goal')} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></p>
    <div className="row">
      <label className="field-label">{t('common.styleProfile')}
        <select value={profile} onChange={(e) => setProfile(e.target.value)}>
          <option value="">{t('common.noProfile')}</option>
          {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <button disabled={busy || !prompt.trim()} onClick={draft}>{t(busy ? 'common.writing' : 'batch.writeTemplate')}</button>
    </div>
    <p><textarea rows="4" aria-label={t('batch.template')} placeholder={t('batch.templatePlaceholder')} value={template} onChange={(e) => setTemplate(e.target.value)} /></p>
    <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> {t('common.useForTraining')}</label>
    {template.trim() && rows.map((r) => r.problem
      ? <p key={r.line}>{t('batch.row', { n: r.line, problem: r.problem })}</p>
      : <div className="bubble" key={r.line}>
        <div style={{ whiteSpace: 'pre-wrap' }}>{r.text}</div>
        <Send phone={r.phone} name={names[r.phone]} text={r.text} onOpen={() => save([r], 'opened')}
          direct={{ body: { messageId: saved.current.get(r.phone + r.text), prompt_input: prompt || 'Batch', use_for_training: train, style_profile_id: profile || null },
            onDone: (id) => { saved.current.set(r.phone + r.text, id); reload(); } }} />
      </div>)}
    <p><button disabled={!ready.length} onClick={() => save(ready, 'draft')}>{t('batch.saveN', { n: ready.length })}</button></p>
  </>;
}
