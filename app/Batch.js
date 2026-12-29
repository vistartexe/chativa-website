'use client';
import { useRef, useState } from 'react';
import { db } from '../lib/supabase';
import { normalize } from '../lib/wa';
import { parseCsv, fill } from '../lib/batch';

export default function Batch({ prefs, profiles, names, Send, reload, say }) {
  const [csv, setCsv] = useState('');
  const [prompt, setPrompt] = useState('');
  const [profile, setProfile] = useState('');
  const [template, setTemplate] = useState('');
  const [train, setTrain] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = useRef(new Set());
  const all = parseCsv(csv);
  const seen = new Set();
  const rows = all.slice(0, 100).map((row, i) => {
    const phone = normalize(row.phone || '', prefs.country);
    const { text, missing } = fill(template, { ...row, name: row.name || names[phone] });
    const problem = !phone ? 'check the phone number' : seen.has(phone) ? 'duplicate number' : missing.length ? `missing ${missing.join(', ')}` : '';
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
    } catch { say('Could not reach the server. Try again.'); }
    finally { setBusy(false); }
  }
  async function save(list, status) {
    if (status === 'opened') for (const r of list.filter((x) => saved.current.has(x.phone + x.text))) {
      await db().from('messages').update({ status }).eq('phone_e164', r.phone).eq('final_text', r.text).in('status', ['draft', 'ready']);
    }
    const fresh = list.filter((r) => !saved.current.has(r.phone + r.text));
    if (!fresh.length) { reload(); return say('Already saved. See Drafts.'); }
    fresh.forEach((r) => saved.current.add(r.phone + r.text));
    const { error } = await db().from('messages').insert(fresh.map((r) => ({
      phone_e164: r.phone, prompt_input: prompt || 'Batch', generated_text: '', final_text: r.text,
      status, use_for_training: train, style_profile_id: profile || null })));
    if (error) fresh.forEach((r) => saved.current.delete(r.phone + r.text));
    say(error ? error.message : `Saved ${fresh.length} to Drafts.`);
    reload();
  }
  return <>
    <p><input type="file" accept=".csv" aria-label="Recipient CSV file" onChange={async (e) => { const f = e.target.files[0]; if (f) setCsv(await f.text()); }} /></p>
    <p><textarea rows="5" aria-label="Recipients" placeholder={'phone,name,company\n0812-3456-7890,Sari,Toko Maju'} value={csv} onChange={(e) => setCsv(e.target.value)} /></p>
    {all.length > 0 && all[0].phone === undefined && <p>The first line needs a column named phone.</p>}
    {all.length > 100 && <p>Only the first 100 of {all.length} rows are used.</p>}
    <p className="hint">The first line names the columns. In the template, {'{{name}}'} is replaced with each person’s name.</p>
    <p><input aria-label="Message goal" placeholder="What should the message say?" value={prompt} onChange={(e) => setPrompt(e.target.value)} /></p>
    <div className="row">
      <select aria-label="Style profile" value={profile} onChange={(e) => setProfile(e.target.value)}>
        <option value="">No style profile</option>
        {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button disabled={busy || !prompt.trim()} onClick={draft}>{busy ? 'Writing…' : 'Write template'}</button>
    </div>
    <p><textarea rows="4" aria-label="Template" placeholder="Template, for example: Halo {{name}}, apa kabar {{company}}?" value={template} onChange={(e) => setTemplate(e.target.value)} /></p>
    <label><input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} /> Use for training</label>
    {template.trim() && rows.map((r) => r.problem
      ? <p key={r.line}>Row {r.line}: {r.problem}.</p>
      : <div className="bubble" key={r.line}>
        <div style={{ whiteSpace: 'pre-wrap' }}>{r.text}</div>
        <Send phone={r.phone} name={names[r.phone]} text={r.text} onOpen={() => save([r], 'opened')} />
      </div>)}
    <p><button disabled={!ready.length} onClick={() => save(ready, 'draft')}>Save {ready.length} drafts</button></p>
  </>;
}
