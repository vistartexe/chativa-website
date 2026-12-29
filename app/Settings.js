'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
const countries = { ID: 'Indonesia (+62)', MY: 'Malaysia (+60)', SG: 'Singapore (+65)', AU: 'Australia (+61)', IN: 'India (+91)', GB: 'United Kingdom (+44)', US: 'United States (+1)' };

export default function Settings({ values, choices, onSaved, say }) {
  const [v, setV] = useState(values);
  const pick = (k, label, options) => <p><label>{label} <select value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{options.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label></p>;
  async function save() {
    const { error } = await db().from('user_settings').upsert(v);
    if (error) return say(error.message);
    onSaved(v); say('Settings saved.');
  }
  return <>
    {pick('country', 'Default country', Object.entries(countries))}
    {Object.entries(choices).map(([k, list]) => <div key={k}>{pick(k, `Default ${k}`, list.map((o) => [o, o]))}</div>)}
    <button onClick={save}>Save settings</button>
  </>;
}
