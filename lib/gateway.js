const url = () => process.env.WA_GATEWAY_URL?.replace(/\/+$/, '');
export const isGatewayConfigured = () => !!(url() && process.env.WA_GATEWAY_KEY);
const fail = (error, status) => ({ ok: false, error, status });

export async function sendViaGateway(phoneE164, text) {
  if (!isGatewayConfigured()) return fail('Server setup: add WA_GATEWAY_URL and WA_GATEWAY_KEY to .env.local, then restart.', 503);
  const phone = String(phoneE164 || '').replace(/\D/g, '');
  if (phone.length < 6 || phone.length > 15) return fail('Invalid phone number.', 400);
  try {
    const r = await fetch(`${url()}/send`, {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': process.env.WA_GATEWAY_KEY },
      body: JSON.stringify({ phone, text }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, id: d.id };
    if (r.status === 401) return fail('Gateway API key mismatch. Check WA_GATEWAY_KEY in .env.local.', 401);
    if (r.status === 503) return fail('WhatsApp is not connected yet. Scan the QR code in wa-gateway.', 503);
    return fail(d.error || `Gateway returned HTTP ${r.status}.`, r.status);
  } catch (e) {
    // A timeout may mean the message went out, so don't invite a blind retry.
    if (e.name === 'TimeoutError') return fail('The gateway did not answer in time. Check the chat before retrying.', 504);
    return fail('WhatsApp gateway is offline. Start wa-gateway in PowerShell.', 502);
  }
}

export async function checkGatewayHealth() {
  try {
    const r = await fetch(`${url()}/health`, { signal: AbortSignal.timeout(3000), cache: 'no-store' });
    if (!r.ok) throw new Error();
    return { reachable: true, connected: Boolean((await r.json()).connected) };
  } catch { return { reachable: false, connected: false }; }
}
