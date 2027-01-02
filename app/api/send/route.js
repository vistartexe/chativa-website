import { userSession as session } from '../../../lib/user-config';
import { fail } from '../../../lib/api-user';
import { sendNow } from '../../../lib/outbox';
import { isWhatsAppConfigured } from '../../../lib/whatsapp-api';
export async function POST(req) {
  const sb = await session();
  if (!sb) return fail('Sign in and connect Supabase in Settings.', 401);
  if (!isWhatsAppConfigured()) return fail('WhatsApp Cloud API is not configured.', 503);
  const sent = await sendNow(sb, await req.json());
  if (sent.error) return fail(sent.error.message);
  if (sent.retryAfterSec) return Response.json({ error: 'cooldown_active', retryAfterSec: sent.retryAfterSec }, { status: 429 });
  const r = sent.result;
  return r.ok ? Response.json({ id: sent.id }) : Response.json({ id: sent.id, error: r.error }, { status: 502 });
}
