export const isWhatsAppConfigured = () => !!(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
const errors = { 190: 'WhatsApp access token is invalid or expired.', 131047: 'Outside the 24-hour window. Meta requires an approved template.', 131030: 'Recipient is not an allowed test number.', 131026: 'This number cannot receive the message.', 130429: 'WhatsApp rate limit reached. Try again later.' };
export async function sendWhatsAppText({ to, text }) {
  if (!isWhatsAppConfigured()) return { ok: false, error: 'WhatsApp Cloud API is not configured.' };
  const { WHATSAPP_API_VERSION: v = 'v22.0', WHATSAPP_PHONE_NUMBER_ID: id, WHATSAPP_ACCESS_TOKEN: token } = process.env;
  try {
    const r = await fetch(`https://graph.facebook.com/${v}/${id}/messages`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: text } }),
    });
    const d = await r.json();
    return r.ok ? { ok: true, messageId: d.messages?.[0]?.id } : { ok: false, error: errors[d.error?.code] || d.error?.message || 'WhatsApp rejected the message.' };
  } catch { return { ok: false, error: 'No response from WhatsApp. Check the chat before retrying.' }; }
}
