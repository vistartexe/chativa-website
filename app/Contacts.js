'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { normalize } from '../lib/wa';
import { usePrefs } from './PrefsProvider';
const empty = { display_name: '', phone_e164: '', tags: '', notes: '' };

export default function Contacts({ contacts, messages, country, reload, say, go }) {
  const { t, lang } = usePrefs();
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState('');
  const field = (k, label) => <p><input aria-label={label} placeholder={label} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></p>;
  async function save() {
    const typed = form.phone_e164.trim();
    const phone = normalize(form.id && /^\d+$/.test(typed) && !typed.startsWith('0') ? `+${typed}` : typed, country);
    if (!phone) return say('contacts.badPhone');
    const row = { display_name: form.display_name, phone_e164: phone, notes: form.notes, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) };
    const q = db().from('contacts');
    const { error } = await (form.id ? q.update(row).eq('id', form.id) : q.insert(row));
    if (error) return say(error.code === '23505' ? 'contacts.duplicate' : error.message);
    setForm(empty); say('contacts.saved'); reload();
  }
  async function remove(id) {
    if (!confirm(t('contacts.confirmDelete'))) return;
    const { error } = await db().from('contacts').delete().eq('id', id);
    if (error) say(error.message);
    reload();
  }
  return <>
    {field('display_name', t('contacts.name'))}
    {field('phone_e164', t('contacts.phone'))}
    {field('tags', t('contacts.tags'))}
    <p className="hint">{t('contacts.tagsHint')}</p>
    {field('notes', t('contacts.notes'))}
    <div className="row">
      <button onClick={save}>{t(form.id ? 'contacts.save' : 'contacts.add')}</button>
      {form.id && <button onClick={() => setForm(empty)}>{t('common.cancel')}</button>}
    </div>
    {!contacts.length && <p>{t('contacts.empty')} <button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {contacts.map((c) => <section key={c.id}>
      <h3>{c.display_name || t('contacts.noName')} +{c.phone_e164}</h3>
      <p>{[c.tags.join(', '), c.notes].filter(Boolean).join('. ')}</p>
      <div className="row">
        <button onClick={() => setOpen(open === c.id ? '' : c.id)}>{t(open === c.id ? 'contacts.hide' : 'contacts.show')}</button>
        <button onClick={() => setForm({ ...c, tags: c.tags.join(', ') })}>{t('common.edit')}</button>
        <button onClick={() => remove(c.id)}>{t('common.delete')}</button>
      </div>
      {open === c.id && (messages.filter((m) => m.phone_e164 === c.phone_e164).map((m) => <div className="bubble" key={m.id}>
        <div style={{ whiteSpace: 'pre-wrap' }}>{m.final_text}</div>
        <small>{new Date(m.created_at).toLocaleString(lang === 'id' ? 'id-ID' : undefined)}, {t(`status.${m.status}`)}</small>
      </div>))}
      {open === c.id && !messages.some((m) => m.phone_e164 === c.phone_e164) && <p>{t('contacts.noMessages')}</p>}
    </section>)}
  </>;
}
