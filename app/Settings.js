'use client';
import { useState } from 'react';
import { db } from '../lib/supabase';
import Icon, { Flag } from './Icons';
import { countries } from '../lib/wa';
import { usePrefs } from './PrefsProvider';

export default function Settings({ values, choices, onSaved, say }) {
  const { t, theme, setTheme, lang, setLang } = usePrefs();
  const [v, setV] = useState(values);
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const region = new Intl.DisplayNames([lang], { type: 'region' });
  const pick = (k, label, options) => <p className="settings-default"><label>{label} <select value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{options.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label></p>;
  async function save() {
    const { error } = await db().from('user_settings').upsert(v);
    if (error) return say(error.message);
    onSaved(v); say('note.settingsSaved');
  }
  return <>
    <section className="panel" aria-label={t('settings.appearance')}>
      <h3>{t('settings.appearance')}</h3>
      <div className="row">
        <span id="theme-label">{t('settings.theme')}</span>
        <span className={`segmented theme-switch ${theme === 'dark' ? 'is-dark' : 'is-light'}`} role="group" aria-labelledby="theme-label" onClick={toggleTheme}>
          {[['light', 'sun'], ['dark', 'moon']].map(([name, icon]) => <button key={name} type="button" aria-pressed={theme === name}><Icon name={icon} />{t(`settings.${name}`)}</button>)}
        </span>
      </div>
      <div className="row">
        <label htmlFor="ui-language">{t('settings.uiLanguage')}</label>
        <span className="lang-select">
          <Flag lang={lang} />
          <select id="ui-language" value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="id">🇮🇩 Indonesia</option>
            <option value="en">🇬🇧 English</option>
          </select>
        </span>
      </div>
      <p>{t('settings.browserOnly')}</p>
    </section>
    <h3>{t('settings.defaults')}</h3>
    {pick('country', t('settings.country'), Object.entries(countries).map(([code, dial]) => [code, `${region.of(code)} (+${dial})`]))}
    {Object.entries(choices).map(([k, list]) => <div key={k}>{pick(k, t(`settings.${k}`), list.map((o) => [o, t(`opt.${o}`)]))}</div>)}
    <button onClick={save}>{t('settings.save')}</button>
  </>;
}
