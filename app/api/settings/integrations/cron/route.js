import { createHash, randomBytes } from 'node:crypto';
import { admin } from '../../../../../lib/supabase-admin';
import { reply, currentUser } from '../../../../../lib/integrations';

// A new secret replaces the old one. Only its hash is stored, so it is shown this once.
export async function POST(req) {
  const user = await currentUser();
  if (!user) return reply({ error: 'integrations.signIn' }, 401);
  const secret = randomBytes(32).toString('hex');
  const { error } = await admin().from('users').upsert({ id: user.id, email: user.email, cron_secret_hash: createHash('sha256').update(secret).digest('hex') });
  if (error) return reply({ error: 'integrations.unavailable' }, 503);
  return reply({ url: `${new URL(req.url).origin}/api/cron/send-scheduled?uid=${user.id}`, header: `Bearer ${secret}` });
}
