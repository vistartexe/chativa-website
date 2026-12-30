import { session, fail } from '../../../../lib/api-user';
import { put, deliver, claim } from '../../../../lib/outbox';
import { isGatewayConfigured } from '../../../../lib/gateway';

export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Sign in again.', 401);
  if (!isGatewayConfigured()) return fail('Server setup: add WA_GATEWAY_URL and WA_GATEWAY_KEY to .env.local, then restart.', 503);
  const b = await req.json().catch(() => ({}));
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!/^\d{6,15}$/.test(phone) || !b.text?.trim()) return fail('Enter a valid phone number and a message.', 400);
  // Claim the row before sending, so a double click cannot send twice.
  const { data, error } = await put(sb, { ...b, phone }, claim);
  if (error) return fail(error.message, 400);
  const r = await deliver(sb, data);
  return r.ok ? Response.json({ ok: true, id: data.id }) : Response.json({ id: data.id, error: r.error }, { status: r.status });
}
