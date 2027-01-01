import { session, fail } from '../../../../lib/api-user';
import { sendNow } from '../../../../lib/outbox';
import { isGatewayConfigured } from '../../../../lib/gateway';

export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Sign in again.', 401);
  if (!isGatewayConfigured()) return fail('Server setup: add WA_GATEWAY_URL and WA_GATEWAY_KEY to .env.local, then restart.', 503);
  const b = await req.json().catch(() => ({}));
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!/^\d{6,15}$/.test(phone) || !b.text?.trim()) return fail('Enter a valid phone number and a message.', 400);
  const sent = await sendNow(sb, { ...b, phone });
  if (sent.error) return fail(sent.error.message, 400);
  if (sent.retryAfterSec) return Response.json({ error: 'cooldown_active', retryAfterSec: sent.retryAfterSec }, { status: 429 });
  const r = sent.result;
  return r.ok ? Response.json({ ok: true, id: sent.id }) : Response.json({ id: sent.id, error: r.error }, { status: r.status });
}
