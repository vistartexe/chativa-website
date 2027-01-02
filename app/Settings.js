'use client';
import LanguageSelect from './LanguageSelect';
import { useEffect, useState } from 'react';
import { db } from '../lib/supabase';
import Icon from './Icons';
import Integrations from './Integrations';
import { countries } from '../lib/wa';
import { usePrefs } from './PrefsProvider';

// Nothing changes until "Save settings". guard lets the dashboard confirm before discarding edits.
export default function Settings({ values, choices, onSaved, say, guard }) {
  const { t, theme, setTheme, lang, setLang } = usePrefs();
  const [edits, setEdits] = useState({});
  const [links, setLinks] = useState({});
  const [version, setVersion] = useState(0);
  const saved = values;
  // Only what was changed is kept, so untouched settings follow the saved ones as they load.
  const v = { ...saved, ...edits };
  const isDirty = Object.keys(links).length > 0 || Object.keys(edits).some((k) => edits[k] !== saved[k]);
  const change = (k, value) => setEdits((e) => ({ ...e, [k]: value }));
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const region = new Intl.DisplayNames([lang], { type: 'region' });
  const pick = (k, label, options) => <p className="settings-default"><label>{label} <select value={v[k]} onChange={(e) => change(k, e.target.value)}>{options.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select></label></p>;
  async function save() {
    if (Object.keys(links).length) {
      const r = await fetch('/api/settings/integrations', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: links }) }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (!r?.ok) { say(d?.field ? [d.error, { field: t(`integrations.${d.field}`) }] : d?.error || 'integrations.unavailable'); return false; }
      setLinks({}); setVersion((n) => n + 1);
    }
    const reconnect = Object.keys(links).length > 0;
    // Reload so every screen reads from the new connection.
    const done = () => { say('note.settingsSaved'); if (reconnect) setTimeout(() => location.reload(), 800); return true; };
    if (!Object.keys(edits).length) return done();
    const row = v;
    const { error } = await db().from('user_settings').upsert(row);
    if (error) { say(error.message); return false; }
    onSaved(row); setEdits({});
    return done();
  }
  useEffect(() => {
    guard.current = { isDirty, save, discard: () => { setEdits({}); setLinks({}); } };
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
    <div className="settings-layout">
    <section className="panel settings-appearance" aria-label={t('settings.appearance')}>
      <h3>{t('settings.appearance')}</h3>
      <div className="row">
        <span id="theme-label">{t('settings.theme')}</span>
        <span className={`segmented theme-switch ${theme === 'dark' ? 'is-dark' : 'is-light'}`} role="group" aria-labelledby="theme-label" onClick={toggleTheme}>
          {[['light', 'sun'], ['dark', 'moon']].map(([name, icon]) => <button key={name} type="button" aria-pressed={theme === name}><Icon name={icon} />{t(`settings.${name}`)}</button>)}
        </span>
      </div>
      <div className="row">
        <label htmlFor="ui-language">{t('settings.uiLanguage')}</label>
        <LanguageSelect id="ui-language" />
      </div>
      <p>{t('settings.browserOnly')}</p>
    </section>
    <div>
    <h3>{t('settings.defaults')}</h3>
    {pick('country', t('settings.country'), Object.entries(countries).map(([code, dial]) => [code, `${region.of(code)} (+${dial})`]))}
    {Object.entries(choices).map(([k, list]) => <div key={k}>{pick(k, t(`settings.${k}`), list.map((o) => [o, t(k === 'language' ? `settings.languageOption.${o}` : `opt.${o}`)]))}</div>)}
    </div>
    <Integrations edits={links} setEdits={setLinks} version={version} say={say} />
    </div>
    <button onClick={() => confirm(t('settings.confirmSave')) && save()}>{t('settings.save')}</button>
  </>;
}
