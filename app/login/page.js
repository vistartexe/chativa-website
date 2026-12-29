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
    <h1>ChatCraft WA</h1>
    <p className="bubble">Sign in to write your next message.</p>
    <form onSubmit={signIn}>
      <p><input name="email" type="email" placeholder="Email" aria-label="Email" required /></p>
      <p><input name="password" type="password" placeholder="Password" aria-label="Password" required /></p>
      <button>Sign in</button>
      <p role="alert">{error}</p>
    </form>
  </main>;
}
