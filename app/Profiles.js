'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import { approved } from '../lib/wa';

export default function Profiles({ profiles, messages, tones, reload, distill, say, go }) {
  const [name, setName] = useState('');
  const [tone, setTone] = useState(tones[0]);
  async function run(query) {
    const { error } = await query;
    if (error) say(error.code === '23505' ? 'You already have a profile with that name.' : error.message);
    reload();
    return !error;
  }
  const table = () => db().from('style_profiles');
  return <>
    <div className="row">
      <input aria-label="Profile name" placeholder="Profile name, such as Sales follow-up" value={name} onChange={(e) => setName(e.target.value)} />
      <select aria-label="Default tone" value={tone} onChange={(e) => setTone(e.target.value)}>{tones.map((t) => <option key={t}>{t}</option>)}</select>
      <button disabled={!name.trim()} onClick={async () => await run(table().insert({ name: name.trim(), default_tone: tone })) && setName('')}>Add profile</button>
    </div>
    {!profiles.length && <p>No profiles yet. Name one above, then assign drafts to it or import a chat. <button onClick={() => go('Training Data')}>Go to Training Data</button></p>}
    {profiles.map((p) => {
      const count = messages.filter((m) => m.style_profile_id === p.id && approved(m)).length;
      return <section key={p.id}>
        <h3>{p.name}</h3>
        <p>{count} approved messages. {count < 10 && 'Rules are written automatically at 10.'}</p>
        <textarea rows="5" aria-label={`Style rules for ${p.name}`} placeholder="Style rules. You can also type your own." key={p.rules} defaultValue={p.rules}
          onBlur={(e) => e.target.value !== p.rules && run(table().update({ rules: e.target.value }).eq('id', p.id))} />
        <div className="row">
          <button disabled={count < 10} onClick={() => distill(p.id)}>Rewrite rules from messages</button>
          <button onClick={() => confirm('Delete this profile? Its messages stay.') && run(table().delete().eq('id', p.id))}>Delete</button>
        </div>
      </section>;
    })}
  </>;
}
