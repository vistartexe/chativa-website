'use client';
import { useEffect, useState } from 'react';
import { InfoTip } from './Icons';
import { db } from '../lib/supabase';
import { approved } from '../lib/wa';
import { countApprovedMessagesForProfile } from '../lib/stats';
import { usePrefs } from './PrefsProvider';
import ResetButton from './ResetButton';

export default function Profiles({ draft, setDraft, profiles, messages, tones, reload, distill, say, go, onShowMessages, highlightId, guard }) {
  const { t } = usePrefs();
  const { name, tone } = draft;
  const [editing, setEditing] = useState(null);
  const edit = (patch) => setEditing((e) => ({ ...e, ...patch }));
  const orig = editing && profiles.find((p) => p.id === editing.id);
  const dirty = Boolean(orig && (editing.name !== orig.name || editing.tone !== orig.default_tone || editing.rules !== (orig.rules || '')));
  useEffect(() => {
    guard.current = { isDirty: dirty, discard: () => setEditing(null) };
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    if (dirty) window.addEventListener('beforeunload', warn);
    return () => { guard.current = null; window.removeEventListener('beforeunload', warn); };
  }, [dirty, guard]);
  const star = <span className="req-star" aria-hidden="true">*</span>;
  const setName = (value) => setDraft((d) => ({ ...d, name: value }));
  const setTone = (value) => setDraft((d) => ({ ...d, tone: value }));
  // Returns the saved row, or true when the query returns none, or null on failure.
  async function run(query) {
    const { data, error } = await query;
    if (error) say(error.code === '23505' ? 'profiles.duplicate' : error.message);
    reload();
    return error ? null : data || true;
  }
  const table = () => db().from('style_profiles');
  const toneOptions = tones.map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>);
  async function saveEdit() {
    const patch = { name: editing.name.trim(), default_tone: editing.tone, rules: editing.rules };
    if (!await run(table().update(patch).eq('id', editing.id))) return;
    setEditing(null); say({ text: ['profiles.edited', { name: patch.name }], target: { kind: 'profile', id: editing.id } });
  }
  async function add() {
    const added = await run(table().insert({ name: name.trim(), default_tone: tone }).select('id').single());
    if (!added) return;
    setName(''); say({ text: ['profiles.added', { name: name.trim() }], target: { kind: 'profile', id: added.id } });
  }
  return <>
    <div className="profile-add-row">
      <div className="profile-name">
        <div className="field-head">
          <label htmlFor="profiles-name">{t('profiles.name')} {star}</label>
          <ResetButton disabled={!name} onReset={() => setName('')} />
        </div>
        <input id="profiles-name" required placeholder={t('profiles.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <label className="field-label">{t('profiles.tone')}
        <select value={tone} onChange={(e) => setTone(e.target.value)}>{tones.map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>)}</select>
      </label>
      <button disabled={!name.trim()} onClick={add}>{t('profiles.add')}</button>
    </div>
    {!profiles.length && <p><span>{t('profiles.empty')}</span><button className="inline-action" onClick={() => go('Training Data')}>{t('common.goTo', { page: t('page.Training Data') })}</button></p>}
    {profiles.map((p) => {
      const count = countApprovedMessagesForProfile(messages, p.id);
      // Rules are only written from messages still ticked "Use for training".
      const trainable = messages.filter((m) => m.style_profile_id === p.id && approved(m)).length;
      const on = editing?.id === p.id;
      return <section className={highlightId === p.id ? 'profile-item is-highlighted' : 'profile-item'} id={`profile-${p.id}`} key={p.id}>
        {on ? <div className="profile-add-row">
          <label className="field-label"><span className="field-label-text">{t('profiles.name')} {star}</span>
            <input required value={editing.name} onChange={(e) => edit({ name: e.target.value })} /></label>
          <label className="field-label">{t('profiles.tone')}
            <select value={editing.tone} onChange={(e) => edit({ tone: e.target.value })}>{toneOptions}</select></label>
        </div> : <h3>{p.name}</h3>}
        <p className="has-tip profile-meta-note">{t(count === 1 ? 'profiles.approvedOne' : 'profiles.approved', { n: count })} {trainable < count && t('profiles.trainable', { n: trainable })} {trainable < 10 && t('profiles.auto')} <InfoTip text={t('profiles.countInfo')} /></p>
        <textarea rows="5" aria-label={t('profiles.rulesFor', { name: p.name })} placeholder={t('profiles.rulesPlaceholder')} readOnly={!on}
          value={on ? editing.rules : p.rules || ''} onChange={(e) => edit({ rules: e.target.value })} />
        <div className="row">
          {on ? <>
            <button disabled={!editing.name.trim()} onClick={saveEdit}>{t('profiles.saveChanges')}</button>
            <button onClick={() => setEditing(null)}>{t('common.cancel')}</button>
          </> : <>
            <button onClick={() => onShowMessages(p.id)}>{t('common.showMessages')}</button>
            <button disabled={trainable < 10} onClick={() => distill(p.id)}>{t('profiles.rewrite')}</button>
            <button className="btn-orange" onClick={() => (!dirty || confirm(t('profiles.confirmLeave'))) && setEditing({ id: p.id, name: p.name, tone: p.default_tone, rules: p.rules || '' })}>{t('profiles.edit')}</button>
            <button className="btn-danger" onClick={async () => confirm(t('profiles.confirmDelete')) && await run(table().delete().eq('id', p.id)) && say(['profiles.deleted', { name: p.name }])}>{t('common.delete')}</button>
          </>}
        </div>
      </section>;
    })}
  </>;
}
