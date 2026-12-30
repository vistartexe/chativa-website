import { sendWhatsAppText } from './whatsapp-api';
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
// The row must already be claimed (status failed, send_error sending), so a crash never resends it.
export async function deliver(sb, row) {
  const r = await sendWhatsAppText({ to: row.phone_e164, text: row.final_text });
  await sb.from('messages').update(r.ok ? { status: 'sent', sent_at: new Date().toISOString(), wa_message_id: r.messageId, send_error: null }
    : { send_error: r.error }).eq('id', row.id);
  return r;
}
export const claim = { status: 'failed', send_error: 'sending' };
