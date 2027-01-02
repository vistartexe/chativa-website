import { sendViaGateway } from './gateway';
import { getActiveSendCooldown, occupiedFrom } from './cooldown';

// Every row that can block a send or a schedule. RLS scopes it to the user; the cron passes the id.
export function occupiedRows(sb, userId) {
  const since = new Date(Date.now() - 600000).toISOString();
  const q = sb.from('messages').select('id, status, sent_at, dispatched_at, scheduled_at, updated_at, send_error, imported')
    .eq('imported', false)
    .or(`status.eq.scheduled,sent_at.gte.${since},dispatched_at.gte.${since},send_error.eq.sending`);
  return userId ? q.eq('user_id', userId) : q;
}
// Inserts a new row, or updates one that is not sent and not being sent right now.
export async function put(sb, b, patch) {
  const text = b.text?.trim();
  if (!text || text.length > 4096) return { error: { message: 'Message must be 1 to 4096 characters.' } };
  if (b.messageId) {
    const stale = new Date(Date.now() - 300000).toISOString();
    return sb.from('messages').update({ ...patch, final_text: b.text }).eq('id', b.messageId).neq('status', 'sent')
      .or(`send_error.is.null,send_error.neq.sending,updated_at.lt.${stale}`).select().single();
  }
  if (!/^\d{8,15}$/.test(b.phone)) return { error: { message: 'Invalid phone number.' } };
  return sb.from('messages').insert({ ...patch, phone_e164: b.phone, final_text: b.text, generated_text: b.generated_text || b.text,
    prompt_input: b.prompt_input || '', incoming_context: b.incoming_context, use_for_training: b.use_for_training ?? true,
    style_profile_id: b.style_profile_id || null }).select().single();
}
// The row must already be claimed (status draft, send_error sending), so a crash never resends it.
export async function deliver(sb, row) {
  const r = await sendViaGateway(row.phone_e164, row.final_text, sb.gateway);
  const at = new Date().toISOString();
  // A gateway timeout (504) may still have sent the message, so it starts the cooldown too.
  await sb.from('messages').update(r.ok ? { status: 'sent', sent_at: at, dispatched_at: at, wa_message_id: r.id, send_error: null }
    : { send_error: r.error, ...(r.status === 504 && { dispatched_at: at }) }).eq('id', row.id);
  return r;
}
export const claim = { status: 'draft', send_error: 'sending' };

// "Send now": refused inside the cooldown, claimed so it cannot go twice, then delivered.
export async function sendNow(sb, b) {
  const cooldown = async (excludeId) => {
    const { data, error } = await occupiedRows(sb);
    if (error) return { error };
    return getActiveSendCooldown(occupiedFrom(data, excludeId).sent);
  };
  const retry = (c) => ({ retryAfterSec: Math.ceil(c.remainingMs / 1000) });
  const before = await cooldown();
  if (before.error) return { error: before.error };
  if (before.blocked) return retry(before);
  const previous = b.messageId ? (await sb.from('messages').select('status, send_error').eq('id', b.messageId).maybeSingle()).data : null;
  const { data, error } = await put(sb, b, claim);
  if (error) return { error };
  // Look again now that the row is claimed: another send may have started at the same moment.
  const after = await cooldown(data.id);
  if (after.error || after.blocked) {
    await sb.from('messages').update({ status: previous?.status || 'draft', send_error: previous?.send_error || null }).eq('id', data.id);
    return after.error ? { error: after.error } : retry(after);
  }
  return { id: data.id, result: await deliver(sb, data) };
}
