'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { normalize } from '../lib/wa';
const empty = { display_name: '', phone_e164: '', tags: '', notes: '' };

export default function Contacts({ contacts, messages, country, reload, say, go }) {
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState('');
  const field = (k, label) => <p><input aria-label={label} placeholder={label} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></p>;
  async function save() {
    const typed = form.phone_e164.trim();
    const phone = normalize(form.id && /^\d+$/.test(typed) && !typed.startsWith('0') ? `+${typed}` : typed, country);
    if (!phone) return say('Check the phone number.');
    const row = { display_name: form.display_name, phone_e164: phone, notes: form.notes, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) };
    const q = db().from('contacts');
    const { error } = await (form.id ? q.update(row).eq('id', form.id) : q.insert(row));
    if (error) return say(error.code === '23505' ? 'That number is already in your contacts.' : error.message);
    setForm(empty); say('Contact saved.'); reload();
  }
  async function remove(id) {
    if (!confirm('Delete this contact? Its messages stay.')) return;
    const { error } = await db().from('contacts').delete().eq('id', id);
    if (error) say(error.message);
    reload();
  }
  return <>
    {field('display_name', 'Name')}
    {field('phone_e164', 'Phone number')}
    {field('tags', 'Tags, separated by commas')}
    <p className="hint">Tags help you recognise groups, such as client or supplier.</p>
    {field('notes', 'Notes')}
    <div className="row">
      <button onClick={save}>{form.id ? 'Save changes' : 'Add contact'}</button>
      {form.id && <button onClick={() => setForm(empty)}>Cancel</button>}
    </div>
    {!contacts.length && <p>No contacts yet. Add one here or start writing in Compose. <button onClick={() => go('Compose')}>Go to Compose</button></p>}
    {contacts.map((c) => <section key={c.id}>
      <h3>{c.display_name || 'No name'} +{c.phone_e164}</h3>
      <p>{[c.tags.join(', '), c.notes].filter(Boolean).join('. ')}</p>
      <div className="row">
        <button onClick={() => setOpen(open === c.id ? '' : c.id)}>{open === c.id ? 'Hide messages' : 'Show messages'}</button>
        <button onClick={() => setForm({ ...c, tags: c.tags.join(', ') })}>Edit</button>
        <button onClick={() => remove(c.id)}>Delete</button>
      </div>
      {open === c.id && (messages.filter((m) => m.phone_e164 === c.phone_e164).map((m) => <div className="bubble" key={m.id}>
        <div style={{ whiteSpace: 'pre-wrap' }}>{m.final_text}</div>
        <small>{new Date(m.created_at).toLocaleString()}, {m.status}</small>
      </div>))}
      {open === c.id && !messages.some((m) => m.phone_e164 === c.phone_e164) && <p>No saved messages for this number.</p>}
    </section>)}
  </>;
}
