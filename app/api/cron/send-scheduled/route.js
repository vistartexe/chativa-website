import { createHash, timingSafeEqual } from 'node:crypto';
import { userDb } from '../../../../lib/user-config';
import { admin } from '../../../../lib/supabase-admin';
import { deliver, claim, occupiedRows } from '../../../../lib/outbox';
import { GRACE_WINDOW_MS, TIMEFRAME_ERROR, occupiedFrom, getActiveSendCooldown } from '../../../../lib/cooldown';
export const maxDuration = 60;
// A run may wait out a cooldown until this point, leaving time for the send itself.
const WAIT_LIMIT_MS = 10000;
async function run(req) {
  const uid = new URL(req.url).searchParams.get('uid');
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  const denied = () => new Response('Unauthorized', { status: 401 });
  if (!uid || !token) return denied();
  const { data: owner } = await admin().from('users').select('cron_secret_hash').eq('id', uid).maybeSingle();
  const stored = Buffer.from(owner?.cron_secret_hash || '', 'hex');
  if (stored.length !== 32 || !timingSafeEqual(stored, createHash('sha256').update(token).digest())) return denied();
  const sb = await userDb(uid);
  if (!sb) return Response.json({ error: 'Supabase is not connected.' }, { status: 409 });
  const iso = (ms = Date.now()) => new Date(ms).toISOString();
  const start = Date.now();
  const out = { processed: 0, sent: 0, failed: 0, unscheduled: 0 };
  // Messages whose window has passed are never sent late.
  const missed = await sb.from('messages').update({ status: 'unscheduled', send_error: TIMEFRAME_ERROR })
    .eq('status', 'scheduled').lt('scheduled_at', iso(start - GRACE_WINDOW_MS)).select('id');
  if (missed.error) return Response.json({ error: missed.error.message }, { status: 500 });
  out.unscheduled = missed.data.length;
  const { data, error } = await sb.from('messages').select('id, user_id, scheduled_at').eq('status', 'scheduled').lte('scheduled_at', iso()).order('scheduled_at').limit(25);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  for (const { id, user_id, scheduled_at } of data) {
    if (Date.now() - start > 12000) break;
    const taken = await occupiedRows(sb, user_id);
    if (taken.error) { out.error = taken.error.message; break; }
    // Personal number: one message per cooldown of 60 to 90 seconds.
    const { remainingMs } = getActiveSendCooldown(occupiedFrom(taken.data).sent);
    if (remainingMs) {
      if (Date.now() - start + remainingMs > WAIT_LIMIT_MS) {
        // Too long to wait here. If it would be too late by then, say so now; else the next run takes it.
        if (Date.now() + remainingMs > Date.parse(scheduled_at) + GRACE_WINDOW_MS) {
          const late = await sb.from('messages').update({ status: 'unscheduled', send_error: TIMEFRAME_ERROR }).eq('id', id).eq('status', 'scheduled').select('id');
          out.unscheduled += late.data?.length || 0;
        }
        continue;
      }
      await new Promise((done) => setTimeout(done, remainingMs));
    }
    // Atomic claim: an overlapping run, a cancel or a reschedule makes this match nothing.
    const { data: row } = await sb.from('messages').update(claim).eq('id', id).eq('status', 'scheduled').lte('scheduled_at', iso()).select().maybeSingle();
    if (!row) continue;
    // A "Send now" may have started at the same moment: hand the row back and let the next run take it.
    const again = await occupiedRows(sb, user_id);
    if (again.error || getActiveSendCooldown(occupiedFrom(again.data, id).sent).blocked) {
      await sb.from('messages').update({ status: 'scheduled', send_error: null }).eq('id', id);
      continue;
    }
    out.processed++;
    const r = await deliver(sb, row).catch((e) => ({ ok: false, error: e.message }));
    out[r.ok ? 'sent' : 'failed']++;
    if (!r.ok) await sb.from('messages').update({ status: 'unscheduled', send_error: r.error }).eq('id', id);
    // Gateway trouble: leave the rest scheduled for the next run.
    if ([401, 403, 502, 503, 504].includes(r.status)) break;
  }
  out.remaining = data.length - out.processed;
  return Response.json(out);
}
export { run as GET, run as POST };
