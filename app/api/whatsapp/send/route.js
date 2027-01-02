import { userSession as session } from '../../../../lib/user-config';
import { fail } from '../../../../lib/api-user';
import { sendNow } from '../../../../lib/outbox';
import { isGatewayConfigured } from '../../../../lib/gateway';

export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Sign in and connect Supabase in Settings.', 401);
  if (!isGatewayConfigured(sb.gateway)) return fail('WhatsApp gateway is not configured. Add your Railway gateway link in Settings.', 503);
  const b = await req.json().catch(() => ({}));
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!/^\d{6,15}$/.test(phone) || !b.text?.trim()) return fail('Enter a valid phone number and a message.', 400);
  const sent = await sendNow(sb, { ...b, phone });
  if (sent.error) return fail(sent.error.message, 400);
  if (sent.retryAfterSec) return Response.json({ error: 'cooldown_active', retryAfterSec: sent.retryAfterSec }, { status: 429 });
  const r = sent.result;
  return r.ok ? Response.json({ ok: true, id: sent.id }) : Response.json({ id: sent.id, error: r.error }, { status: r.status });
}
