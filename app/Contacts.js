'use client';
import { isCountryLocked, formatContact, getPhoneFormatExamples, detectCountryFromE164 } from '../lib/wa';
import { db } from '../lib/supabase';
import { normalize } from '../lib/wa';
import { useState } from 'react';
import { ToneIcon } from './Icons';
import { notice, noticeText } from '../lib/notice';
import PhoneInput from './PhoneInput';
import ResetButton from './ResetButton';
import { usePrefs } from './PrefsProvider';
const empty = { display_name: '', phone_e164: '', tags: '', notes: '' };

export default function Contacts({ draft, setDraft, contacts, country, reload, say, go, onShowMessages, highlightId }) {
  const { t } = usePrefs();
  const { form, picked } = draft;
  const [err, setErr] = useState(null);
  const fail = (key, msg) => { const input = { text: msg, field: key === 'phone_e164' ? 'field.phone' : undefined }; setErr({ key, ...notice(input) }); say(input); };
  const under = (key) => err?.key === key && <p className={`alert tone-${err.tone}`} role="alert"><ToneIcon tone={err.tone} /><span>{noticeText(t, err)}</span></p>;
  const dial = picked || country;
  // The phone warning stays, and stays current, until the number is valid.
  const checkPhone = (raw, code) => {
    const value = raw.trim();
    if (normalize(value, code)) return setErr(null);
    setErr({ key: 'phone_e164', ...notice({ text: value ? ['contacts.badPhone', { value }] : 'compose.needNumber', field: 'field.phone' }) });
  };
  const set = (patch) => {
    if ('phone_e164' in patch) { if (err?.key === 'phone_e164') checkPhone(patch.phone_e164, dial); }
    else if (err?.key in patch) setErr(null);
    setDraft((d) => ({ ...d, form: { ...d.form, ...patch } }));
  };
  const setPicked = (value) => {
    if (err?.key === 'phone_e164') checkPhone(form.phone_e164, value || country);
    setDraft((d) => ({ ...d, picked: value }));
  };
  const reset = () => setErr(null) || setDraft({ form: empty, picked: '' });
  // Saved numbers already carry their country code, so show it with + and match the dropdown to it.
  const edit = (c) => setErr(null) || setDraft({
    form: { ...c, phone_e164: `+${c.phone_e164}`, tags: (c.tags || []).join(', ') },
    picked: detectCountryFromE164(c.phone_e164) || '',
  });
  const head = (k, id, label, onReset = () => set({ [k]: '' })) => <div className="field-head">
    <label htmlFor={id}>{label}</label>
    <ResetButton disabled={!form[k]} onReset={onReset} />
  </div>;
  const field = (k, id, label) => <>
    {head(k, id, label)}
    <p><input id={id} placeholder={label} value={form[k] || ''} onChange={(e) => set({ [k]: e.target.value })} /></p>
    {under(k)}
  </>;
  async function save() {
    const phone = normalize(form.phone_e164.trim(), dial);
    if (!phone) {
      const value = form.phone_e164.trim();
      return fail('phone_e164', value ? ['contacts.badPhone', { value }] : 'compose.needNumber');
    }
    const name = (form.display_name || '').trim().toLowerCase();
    if (name && contacts.some((c) => c.id !== form.id && c.display_name?.trim().toLowerCase() === name)) return fail('display_name', 'contacts.errDuplicateName');
    const row = { display_name: form.display_name, phone_e164: phone, notes: form.notes, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) };
    const q = db().from('contacts');
    const { data, error } = await (form.id ? q.update(row).eq('id', form.id) : q.insert(row).select('id').single());
    if (error) return fail(error.code === '23505' ? 'phone_e164' : 'notes', error.code === '23505' ? 'contacts.duplicate' : error.message);
    // An edit is reported under the name and number the contact had before.
    const existing = form.id ? contacts.find((c) => c.id === form.id) : null;
    const who = existing ? formatContact(existing.display_name, existing.phone_e164) : formatContact(row.display_name, phone);
    reset();
    say({ text: [form.id ? 'contacts.edited' : 'contacts.added', { who }], target: { kind: 'contact', id: form.id || data.id } });
    reload();
  }
  async function remove({ id, display_name, phone_e164 }) {
    if (!confirm(t('contacts.confirmDelete'))) return;
    const { error } = await db().from('contacts').delete().eq('id', id);
    if (error) say(error.message);
    else {
      say(['contacts.deleted', { who: formatContact(display_name, phone_e164) }]);
      if (form.id === id) reset();
    }
    reload();
  }
  return <>
    {field('display_name', 'contacts-name', t('contacts.name'))}
    {head('phone_e164', 'contacts-phone', <>{t('contacts.phone')} <span className="req-star" aria-hidden="true">*</span></>, () => { if (err?.key === 'phone_e164') setErr(null); setDraft((d) => ({ form: { ...d.form, phone_e164: '' }, picked: '' })); })}
    <PhoneInput country={dial} onCountryChange={setPicked} id="contacts-phone" placeholder={t('contacts.phone')}
      locked={isCountryLocked(form.phone_e164)} required value={form.phone_e164} onChange={(e) => set({ phone_e164: e.target.value })}
      onBlur={() => form.phone_e164.trim() && checkPhone(form.phone_e164, dial)} />
    {under('phone_e164')}
    <p className="hint">{t('contacts.numberHint', getPhoneFormatExamples(dial))}</p>
    {field('tags', 'contacts-tags', t('contacts.tags'))}
    <p className="hint">{t('contacts.tagsHint')}</p>
    {field('notes', 'contacts-notes', t('contacts.notes'))}
    <div className="row">
      <button onClick={save}>{t(form.id ? 'contacts.save' : 'contacts.add')}</button>
      {form.id && <button onClick={reset}>{t('common.cancel')}</button>}
    </div>
    {!contacts.length && <p><span>{t('contacts.empty')}</span><button className="inline-action" onClick={() => go('Compose')}>{t('common.goTo', { page: t('page.Compose') })}</button></p>}
    {contacts.map((c) => <section className={highlightId === c.id ? 'contact-item is-highlighted' : 'contact-item'} id={`contact-${c.id}`} key={c.id}>
      <h3>{formatContact(c.display_name, c.phone_e164)}</h3>
      {c.tags.length > 0 && <div className="contact-tags">{c.tags.map((tag, i) => <span className="contact-tag-pill" key={i}>{tag}</span>)}</div>}
      {c.notes && <p className="contact-notes">{c.notes}</p>}
      <div className="row">
        <button onClick={() => onShowMessages(c)}>{t('common.showMessages')}</button>
        <button className="btn-orange" onClick={() => edit(c)}>{t('common.edit')}</button>
        <button className="btn-danger" onClick={() => remove(c)}>{t('common.delete')}</button>
      </div>
    </section>)}
  </>;
}
