import { session, fail } from '../../../lib/api-user';
import { put } from '../../../lib/outbox';
import { isWhatsAppConfigured } from '../../../lib/whatsapp-api';
export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Not signed in.', 401);
  if (!isWhatsAppConfigured()) return fail('WhatsApp Cloud API is not configured.', 503);
  const b = await req.json();
  const at = new Date(b.scheduledAt);
  if (!(at > Date.now())) return fail('Pick a time in the future.');
  const { data, error } = await put(sb, b, { status: 'scheduled', scheduled_at: at.toISOString(), send_error: null });
  return error ? fail(error.message) : Response.json({ id: data.id });
}
export async function DELETE(req) {
  const sb = await session();
  if (!sb) return fail('Not signed in.', 401);
  const { messageId } = await req.json();
  const { error } = await sb.from('messages').update({ status: 'draft', scheduled_at: null }).eq('id', messageId).eq('status', 'scheduled').select().single();
  return error ? fail(error.message) : Response.json({ id: messageId });
}
