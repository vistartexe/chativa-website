import { userSession as session } from '../../../lib/user-config';
import { fail } from '../../../lib/api-user';
import { put, occupiedRows } from '../../../lib/outbox';
import { isGatewayConfigured, checkGatewayHealth } from '../../../lib/gateway';
import { occupiedFrom, isInsideCooldownWindow, findNextAvailableSlot, earliestFreeMinute } from '../../../lib/cooldown';
export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Sign in and connect Supabase in Settings.', 401);
  if (!isGatewayConfigured(sb.gateway)) return fail('WhatsApp gateway is not configured.', 503);
  const health = await checkGatewayHealth(sb.gateway);
  if (!health.reachable || !health.connected) return Response.json({ error: 'schedule.gatewayOffline', gatewayOffline: true }, { status: 503 });
  const b = await req.json();
  const now = Date.now();
  const desired = Date.parse(b.scheduledAt);
  if (!(desired > now)) return fail('Pick a time in the future.');
  const rows = await occupiedRows(sb);
  if (rows.error) return fail('Could not check the send cooldown.', 500);
  const occupied = occupiedFrom(rows.data, b.messageId);
  let at = desired;
  if (isInsideCooldownWindow(desired, occupied)) {
    // Only the quick presets may move the time; a time typed by hand is refused.
    if (!b.autoShift) return Response.json({ error: 'cooldown_conflict', nextAvailableAt: new Date(earliestFreeMinute(desired, occupied, now)).toISOString() }, { status: 409 });
    at = findNextAvailableSlot(desired, occupied, now).scheduledAt.getTime();
  }
  const scheduledAt = new Date(at).toISOString();
  const { data, error } = await put(sb, b, { status: 'scheduled', scheduled_at: scheduledAt, send_error: null });
  return error ? fail(error.message) : Response.json({ id: data.id, scheduledAt, shiftedByMs: at - desired });
}
export async function DELETE(req) {
  const sb = await session();
  if (!sb) return fail('Sign in and connect Supabase in Settings.', 401);
  const { messageId } = await req.json();
  const { error } = await sb.from('messages').update({ status: 'draft', scheduled_at: null }).eq('id', messageId).eq('status', 'scheduled').select().single();
  return error ? fail(error.message) : Response.json({ id: messageId });
}
