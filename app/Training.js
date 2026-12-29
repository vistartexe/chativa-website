'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { approved, mask } from '../lib/wa';
import { parseChat, anonymize } from '../lib/chat';

export default function Training({ messages, profiles, change, reload, say, go }) {
  const [raw, setRaw] = useState('');
  const [me, setMe] = useState('');
  const [hide, setHide] = useState('');
  const [profile, setProfile] = useState('');
  const [busy, setBusy] = useState(false);
  const chat = parseChat(raw);
  const senders = [...new Set(chat.map((m) => m.sender))];
  // Text without chat timestamps counts as your own messages, split on blank lines.
  const mine = chat.length ? chat.filter((m) => m.sender === me).map((m) => m.text) : raw.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  const names = [...senders.filter((s) => s !== me), ...hide.split(',')];
  const clean = mine.slice(-300).map((t) => anonymize(t, names));

  async function add() {
    setBusy(true);
    // Old dates keep imports behind your real messages.
    const base = Date.UTC(2000, 0, 1);
    const { error } = await db().from('messages').insert(clean.map((text, i) => ({
      phone_e164: '', prompt_input: 'Imported', generated_text: text, final_text: text, status: 'archived',
      imported: true, style_profile_id: profile, created_at: new Date(base + i * 1000).toISOString() })));
    setBusy(false);
    if (error) return say(error.message);
    setRaw(''); say(`Imported ${clean.length} messages.`); reload();
  }
  function download() {
    const lines = messages.filter((m) => approved(m) && !m.imported)
      .map((m) => JSON.stringify({ prompt: mask(m.prompt_input), completion: mask(m.final_text) }));
    if (!lines.length) return say('No approved messages to export yet.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'application/jsonl' }));
    a.download = 'chativa-training.jsonl';
    a.click();
  }
  return <>
    <p><input type="file" accept=".txt" aria-label="WhatsApp chat export" onChange={async (e) => { const f = e.target.files[0]; if (f) { setRaw(await f.text()); setMe(''); } }} /></p>
    <p><textarea rows="5" aria-label="Chat text" placeholder="Or paste a chat, or your own messages with a blank line between them" value={raw} onChange={(e) => setRaw(e.target.value)} /></p>
    {senders.length > 0 && <p><select aria-label="Your name in this chat" value={me} onChange={(e) => setMe(e.target.value)}>
      <option value="">Which name is yours?</option>{senders.map((s) => <option key={s}>{s}</option>)}
    </select></p>}
    <p><input aria-label="Words to hide" placeholder="Other names or words to hide, separated by commas" value={hide} onChange={(e) => setHide(e.target.value)} /></p>
    <p><select aria-label="Style profile for import" value={profile} onChange={(e) => setProfile(e.target.value)}>
      <option value="">{profiles.length ? 'Choose a style profile' : 'Add a style profile first'}</option>
      {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select></p>
    {clean.length > 0 && <>
      <p>{clean.length} of your messages are ready to import{mine.length > 300 && ' (the latest 300)'}. Check the preview:</p>
      {clean.slice(-3).map((t, i) => <div className="bubble" key={i} style={{ whiteSpace: 'pre-wrap' }}>{t}</div>)}
    </>}
    <div className="row">
      <button disabled={busy || !clean.length || !profile} onClick={add}>Import messages</button>
      <button onClick={download}>Export .jsonl</button>
    </div>
    <p>The export holds approved messages written in Chativa, not imports.</p>
    <h3>Saved messages</h3>
    <p className="hint">Untick a message to keep it out of the AI’s memory.</p>
    {!messages.length && <p>Nothing saved yet. Import a chat above or write a message. <button onClick={() => go('Compose')}>Go to Compose</button></p>}
    {messages.slice(0, 200).map((m) => <div className="row" key={m.id}>
      <label><input type="checkbox" checked={m.use_for_training} onChange={(e) => change(m.id, { use_for_training: e.target.checked })} /> {m.final_text.slice(0, 100)}</label>
      {m.imported ? <button onClick={() => change(m.id)}>Delete</button> : <small>{m.status}</small>}
    </div>)}
  </>;
}
