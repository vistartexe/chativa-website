'use client';
import { useState } from 'react';
import { db } from '../../lib/supabase';
export default function Login() {
  const [error, setError] = useState('');
  async function signIn(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await db().auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) setError(error.message); else location.assign('/');
  }
  return <main style={{ maxWidth: 380, paddingTop: '12vh' }}>
    <h1>Chativa</h1>
    <p className="page-note"><b>Chativa</b> helps you generate personalized WhatsApp messages trained on your past chats and launch them via <code>wa.me</code> links or QR codes. Sign in with your tester account to continue.</p>
    <form onSubmit={signIn}>
      <p><input name="email" type="email" placeholder="Email" aria-label="Email" required /></p>
      <p><input name="password" type="password" placeholder="Password" aria-label="Password" required /></p>
      <button>Sign in</button>
      <p role="alert">{error}</p>
    </form>
  </main>;
}
