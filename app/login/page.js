'use client';
import { useState } from 'react';
import { db } from '../../lib/supabase';
import Icon, { Flag } from '../Icons';
import ThemeButton from '../ThemeButton';
import { usePrefs } from '../PrefsProvider';

const known = ['invalid_credentials', 'email_not_confirmed', 'over_request_rate_limit'];

export default function Login() {
  const { t, lang, setLang } = usePrefs();
  // Kept as the error itself, so its message follows a language switch.
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function signIn(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setError(null);
    const { error } = await db().auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) { setError(error); setBusy(false); } else location.assign('/');
  }
  const message = !error ? '' : known.includes(error.code) ? t(`login.error.${error.code}`)
    : error.name === 'AuthRetryableFetchError' ? t('login.error.network') : error.message;

  // tabIndex lets a tap outside the description close it on phones.
  return <main className="login-page" tabIndex={-1}>
    <div className="login-tools">
      <button type="button" className="icon-btn" aria-label={t('login.switchLang')} title={t('login.switchLang')} onClick={() => setLang(lang === 'en' ? 'id' : 'en')}><Flag lang={lang} /></button>
      <ThemeButton />
    </div>
    <div className="login-card">
      <img src="/chativa.png" alt="Chativa" className="login-logo" />
      <h1>Chativa</h1>
      <div className="about">
        <button type="button" className="about-trigger" aria-describedby="about-chativa"
          onClick={(e) => e.currentTarget.focus()} onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}>
          {t('login.about')} <Icon name="info" />
        </button>
        <div className="popover" role="tooltip" id="about-chativa"><div>
          <p>{t('login.description')}</p>
          <ol>{[1, 2, 3].map((n) => <li key={n}>{t(`login.how${n}`)}</li>)}</ol>
          <p>{t('login.tester')}</p>
        </div></div>
      </div>
      <form onSubmit={signIn} className="login-form">
        <div className="login-field">
          <label className="field-label" htmlFor="login-email">
            <span className="field-label-text">{t('login.email')} <span className="req-star" aria-hidden="true">*</span></span>
          </label>
          <input id="login-email" name="email" type="email" autoComplete="email" placeholder={t('login.email')} required />
        </div>
        <div className="login-field">
          <label className="field-label" htmlFor="login-password">
            <span className="field-label-text">{t('login.password')} <span className="req-star" aria-hidden="true">*</span></span>
          </label>
          <input id="login-password" name="password" type="password" autoComplete="current-password" placeholder={t('login.password')} required />
        </div>
        <button className="submit" disabled={busy}>{t(busy ? 'login.signingIn' : 'login.signIn')}</button>
        {message && <p className="login-error" role="alert">{message}</p>}
      </form>
    </div>
  </main>;
}
