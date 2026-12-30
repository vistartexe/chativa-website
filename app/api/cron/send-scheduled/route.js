import { admin } from '../../../../lib/supabase-admin';
import { deliver, claim } from '../../../../lib/outbox';
export const maxDuration = 60;
async function run(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
  const sb = admin();
  const now = () => new Date().toISOString();
  const { data, error } = await sb.from('messages').select('id').eq('status', 'scheduled').lte('scheduled_at', now()).order('scheduled_at').limit(25);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const out = { processed: 0, sent: 0, failed: 0 };
  const start = Date.now();
  for (const { id } of data) {
    if (Date.now() - start > 45000) break;
    // Atomic claim: an overlapping run, a cancel or a reschedule makes this match nothing.
    const { data: row } = await sb.from('messages').update(claim).eq('id', id).eq('status', 'scheduled').lte('scheduled_at', now()).select().maybeSingle();
    if (!row) continue;
    out.processed++;
    out[(await deliver(sb, row)).ok ? 'sent' : 'failed']++;
  }
  return Response.json(out);
}
export { run as GET, run as POST };
