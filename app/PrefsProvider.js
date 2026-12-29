'use client';
import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { translate } from '../lib/i18n';
import { keys } from '../lib/prefs';

const Prefs = createContext(null);
export const usePrefs = () => useContext(Prefs);

export default function PrefsProvider({ children }) {
  const [theme, setTheme] = useState('light');
  const [lang, setLang] = useState('en');
  const [rail, setRail] = useState('open');

  // Pick up what the boot script already put on <html>.
  useLayoutEffect(() => {
    const root = document.documentElement;
    setTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');
    setLang(root.lang === 'id' ? 'id' : 'en');
    setRail(root.dataset.rail === 'collapsed' ? 'collapsed' : 'open');
    delete root.dataset.langPending;
  }, []);

  const keep = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const value = {
    theme, lang, rail,
    t: (key, vars) => translate(lang, key, vars),
    setTheme: (v) => { document.documentElement.dataset.theme = v; keep(keys.theme, v); setTheme(v); },
    setLang: (v) => { document.documentElement.lang = v; keep(keys.lang, v); setLang(v); },
    setRail: (v) => { document.documentElement.dataset.rail = v; keep(keys.rail, v); setRail(v); },
  };
  return <Prefs.Provider value={value}>{children}</Prefs.Provider>;
}
