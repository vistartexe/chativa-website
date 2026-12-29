'use client';
import Icon from './Icons';
import { usePrefs } from './PrefsProvider';

export default function ThemeButton() {
  const { t, theme, setTheme } = usePrefs();
  const label = t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark');
  return <button type="button" className="icon-btn" aria-label={label} title={label} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
    <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
  </button>;
}
