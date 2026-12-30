import { afterEach, expect, test, vi } from 'vitest';
import { sendWhatsAppText } from './whatsapp-api';
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const setup = (ok, body) => { vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 't'); vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '1'); vi.stubGlobal('fetch', async () => ({ ok, json: async () => body })); };
const send = () => sendWhatsAppText({ to: '628123456789', text: 'hi' });
test('needs config', async () => { vi.stubEnv('WHATSAPP_ACCESS_TOKEN', ''); expect((await send()).ok).toBe(false); });
test('success', async () => { setup(true, { messages: [{ id: 'w' }] }); expect(await send()).toEqual({ ok: true, messageId: 'w' }); });
test('maps window error', async () => { setup(false, { error: { code: 131047 } }); expect((await send()).error).toMatch('24-hour'); });
