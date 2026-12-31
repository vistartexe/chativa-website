'use client';
import { formatContact } from '../lib/wa';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { countries, normalize } from '../lib/wa';
import PhoneInput from './PhoneInput';
import { usePrefs } from './PrefsProvider';
const empty = { display_name: '', phone_e164: '', tags: '', notes: '' };

export default function Contacts({ contacts, messages, country, reload, say, go }) {
  const { t, lang } = usePrefs();
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState('');
  const [picked, setPicked] = useState('');
  const dial = picked || country;
  const reset = () => { setForm(empty); setPicked(''); };
  // Saved numbers already carry their country code, so show it with + and match the dropdown to it.
  const edit = (c) => {
    setForm({ ...c, phone_e164: `+${c.phone_e164}`, tags: c.tags.join(', ') });
    setPicked(Object.keys(countries).find((k) => c.phone_e164.startsWith(String(countries[k]))) || '');
  };
  const field = (k, label) => <p><input aria-label={label} placeholder={label} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></p>;
  async function save() {
    const phone = normalize(form.phone_e164.trim(), dial);
    if (!phone) return say('contacts.badPhone');
    const row = { display_name: form.display_name, phone_e164: phone, notes: form.notes, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) };
    const q = db().from('contacts');
    const { error } = await (form.id ? q.update(row).eq('id', form.id) : q.insert(row));
    if (error) return say(error.code === '23505' ? 'contacts.duplicate' : error.message);
    reset(); say('contacts.saved'); reload();
  }
  async function remove(id) {
    if (!confirm(t('contacts.confirmDelete'))) return;
    const { error } = await db().from('contacts').delete().eq('id', id);
    if (error) say(error.message);
    reload();
  }
  return <>
    {field('display_name', t('contacts.name'))}
    <PhoneInput country={dial} onCountryChange={setPicked} aria-label={t('contacts.phone')} placeholder={t('contacts.phone')}
      value={form.phone_e164} onChange={(e) => setForm({ ...form, phone_e164: e.target.value })} />
    {field('tags', t('contacts.tags'))}
    <p className="hint">{t('contacts.tagsHint')}</p>
    {field('notes', t('contacts.notes'))}
    <div className="row">
      <button onClick={save}>{t(form.id ? 'contacts.save' : 'contacts.add')}</button>
      {form.id && <button onClick={reset}>{t('common.cancel')}</button>}
    </div>
    {!contacts.length && <p>{t('contacts.empty')} <button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {contacts.map((c) => <section key={c.id}>
      <h3>{formatContact(c.display_name, c.phone_e164)}</h3>
      {c.tags.length > 0 && <div className="contact-tags">{c.tags.map((tag, i) => <span className="contact-tag-pill" key={i}>{tag}</span>)}</div>}
      {c.notes && <p className="contact-notes">{c.notes}</p>}
      <div className="row">
        <button onClick={() => setOpen(open === c.id ? '' : c.id)}>{t(open === c.id ? 'contacts.hide' : 'contacts.show')}</button>
        <button onClick={() => edit(c)}>{t('common.edit')}</button>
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
