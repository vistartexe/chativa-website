import { session, fail } from '../../../lib/api-user';
import { put, deliver, claim } from '../../../lib/outbox';
import { isWhatsAppConfigured } from '../../../lib/whatsapp-api';
export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Not signed in.', 401);
  if (!isWhatsAppConfigured()) return fail('WhatsApp Cloud API is not configured.', 503);
  const { data, error } = await put(sb, await req.json(), claim);
  if (error) return fail(error.message);
  const r = await deliver(sb, data);
  return r.ok ? Response.json({ id: data.id }) : Response.json({ id: data.id, error: r.error }, { status: 502 });
}
