import { createClient } from '@supabase/supabase-js';
import { admin } from '../../../../../lib/supabase-admin';
import { decrypt } from '../../../../../lib/crypto';
import { fields, reply, currentUser } from '../../../../../lib/integrations';

export async function POST(req) {
  const user = await currentUser();
  if (!user) return reply({ error: 'integrations.signIn' }, 401);
  const { password, field } = await req.json().catch(() => ({}));
  if (!fields.includes(field) || typeof password !== 'string' || !password) return reply({ error: 'integrations.failed' }, 400);
  const db = admin();
  // Counted before the check, in the database, so parallel or multi-server guesses cannot slip past.
  const tries = await db.rpc('count_reveal_attempt', { uid: user.id });
  if (tries.error) return reply({ error: 'integrations.unavailable' }, 503);
  if (tries.data > 5) return reply({ error: 'integrations.tooMany' }, 429);
  // A throwaway client, so the browser's own session cookies are untouched.
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await check.auth.signInWithPassword({ email: user.email, password });
  if (signIn.error) return reply({ error: 'integrations.wrongPassword' }, 401);
  await check.auth.signOut({ scope: 'local' });
  await db.from('users').update({ reveal_count: 0 }).eq('id', user.id);
  const { data, error } = await db.from('users').select(`${field}_enc`).eq('id', user.id).single();
  try {
    if (error) throw error;
    return reply({ value: decrypt(data[`${field}_enc`], `${user.id}:${field}`) });
  } catch { return reply({ error: 'integrations.unavailable' }, 503); }
}
