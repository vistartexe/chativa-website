'use client';
import { db } from '../lib/supabase';
import { approved } from '../lib/wa';
import { countApprovedMessagesForProfile } from '../lib/stats';
import { usePrefs } from './PrefsProvider';
import ResetButton from './ResetButton';

export default function Profiles({ draft, setDraft, profiles, messages, tones, reload, distill, say, go, onShowMessages }) {
  const { t } = usePrefs();
  const { name, tone } = draft;
  const setName = (value) => setDraft((d) => ({ ...d, name: value }));
  const setTone = (value) => setDraft((d) => ({ ...d, tone: value }));
  async function run(query) {
    const { error } = await query;
    if (error) say(error.code === '23505' ? 'profiles.duplicate' : error.message);
    reload();
    return !error;
  }
  const table = () => db().from('style_profiles');
  return <>
    <div className="profile-add-row">
      <div className="profile-name">
        <div className="field-head">
          <label htmlFor="profiles-name">{t('profiles.name')}</label>
          <ResetButton disabled={!name} onReset={() => setName('')} />
        </div>
        <input id="profiles-name" placeholder={t('profiles.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <label className="field-label">{t('profiles.tone')}
        <select value={tone} onChange={(e) => setTone(e.target.value)}>{tones.map((o) => <option key={o} value={o}>{t(`opt.${o}`)}</option>)}</select>
      </label>
      <button disabled={!name.trim()} onClick={async () => { if (await run(table().insert({ name: name.trim(), default_tone: tone }))) { setName(''); say('profiles.added'); } }}>{t('profiles.add')}</button>
    </div>
    {!profiles.length && <p><span>{t('profiles.empty')}</span><button className="inline-action" onClick={() => go('Training Data')}>{t('common.goTo', { page: t('page.Training Data') })}</button></p>}
    {profiles.map((p) => {
      const count = countApprovedMessagesForProfile(messages, p.id);
      // Rules are only written from messages still ticked "Use for training".
      const trainable = messages.filter((m) => m.style_profile_id === p.id && approved(m)).length;
      return <section key={p.id}>
        <h3>{p.name}</h3>
        <p>{t('profiles.approved', { n: count })} {trainable < count && t('profiles.trainable', { n: trainable })} {trainable < 10 && t('profiles.auto')}</p>
        <textarea rows="5" aria-label={t('profiles.rulesFor', { name: p.name })} placeholder={t('profiles.rulesPlaceholder')} key={p.rules} defaultValue={p.rules}
          onBlur={(e) => e.target.value !== p.rules && run(table().update({ rules: e.target.value }).eq('id', p.id))} />
        <div className="row">
          <button onClick={() => onShowMessages(p.id)}>{t('common.showMessages')}</button>
          <button disabled={trainable < 10} onClick={() => distill(p.id)}>{t('profiles.rewrite')}</button>
          <button className="btn-danger" onClick={async () => confirm(t('profiles.confirmDelete')) && await run(table().delete().eq('id', p.id)) && say('profiles.deleted')}>{t('common.delete')}</button>
        </div>
      </section>;
    })}
  </>;
}
