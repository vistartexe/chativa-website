'use client';
import { useEffect, useState } from 'react';
import { db } from '../lib/supabase';
import Icon from './Icons';
import { countries } from '../lib/wa';
import { usePrefs } from './PrefsProvider';

// Nothing changes until "Save settings". guard lets the dashboard ask before leaving with unsaved changes.
export default function Settings({ values, choices, onSaved, say, guard }) {
  const { t, theme, setTheme, lang, setLang } = usePrefs();
  const [edits, setEdits] = useState({});
  const saved = { ...values, theme, uiLang: lang };
  // Only what was changed is kept, so untouched settings follow the saved ones as they load.
  const v = { ...saved, ...edits };
  const isDirty = Object.keys(edits).some((k) => edits[k] !== saved[k]);
  const change = (k, value) => setEdits((e) => ({ ...e, [k]: value }));
  const toggleTheme = () => change('theme', v.theme === 'dark' ? 'light' : 'dark');
  const region = new Intl.DisplayNames([lang], { type: 'region' });
  const pick = (k, label, options) => <p className="settings-default"><label>{label} <select value={v[k]} onChange={(e) => change(k, e.target.value)}>{options.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label></p>;
  async function save() {
    const { theme: nextTheme, uiLang, ...row } = v;
    const { error } = await db().from('user_settings').upsert(row);
    if (error) { say(error.message); return false; }
    setTheme(nextTheme); setLang(uiLang); onSaved(row); setEdits({});
    say('note.settingsSaved');
    return true;
  }
  useEffect(() => {
    guard.current = { isDirty, save, discard: () => setEdits({}) };
    return () => { guard.current = null; };
  });
  useEffect(() => {
    if (!isDirty) return;
    // Reloading or closing the tab would lose the changes.
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);
  return <>
    <section className="panel settings-appearance" aria-label={t('settings.appearance')}>
      <h3>{t('settings.appearance')}</h3>
      <div className="row">
        <span id="theme-label">{t('settings.theme')}</span>
        <span className={`segmented theme-switch ${v.theme === 'dark' ? 'is-dark' : 'is-light'}`} role="group" aria-labelledby="theme-label" onClick={toggleTheme}>
          {[['light', 'sun'], ['dark', 'moon']].map(([name, icon]) => <button key={name} type="button" aria-pressed={v.theme === name}><Icon name={icon} />{t(`settings.${name}`)}</button>)}
        </span>
      </div>
      <div className="row">
        <label htmlFor="ui-language">{t('settings.uiLanguage')}</label>
        <select id="ui-language" value={v.uiLang} onChange={(e) => change('uiLang', e.target.value)}>
          <option value="id">🇮🇩 Indonesia</option>
          <option value="en">🇬🇧 English</option>
        </select>
      </div>
      <p>{t('settings.browserOnly')}</p>
    </section>
    <h3>{t('settings.defaults')}</h3>
    {pick('country', t('settings.country'), Object.entries(countries).map(([code, dial]) => [code, `${region.of(code)} (+${dial})`]))}
    {Object.entries(choices).map(([k, list]) => <div key={k}>{pick(k, t(`settings.${k}`), list.map((o) => [o, t(k === 'language' ? `settings.languageOption.${o}` : `opt.${o}`)]))}</div>)}
    <button onClick={save}>{t('settings.save')}</button>
  </>;
}
