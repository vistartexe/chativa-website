'use client';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

export default function LanguageSelect(props) {
  const { lang, setLang } = usePrefs();
  return <span className="lang-select"><Icon name="network" />
    <select {...props} value={lang} onChange={(e) => setLang(e.target.value)}><option value="id">Indonesia</option><option value="en">English</option></select>
  </span>;
}
