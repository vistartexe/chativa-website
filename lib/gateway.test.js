import { afterEach, expect, test, vi } from 'vitest';
import { sendViaGateway, checkGatewayHealth } from './gateway';
const gw = { url: 'http://gw', apiKey: 'k' };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const reply = (status, body) => { const f = vi.fn(async () => Response.json(body, { status })); vi.stubGlobal('fetch', f); return f; };
const down = () => vi.stubGlobal('fetch', async () => { throw new TypeError('ECONNREFUSED'); });
const send = () => sendViaGateway('+62 812-3456-789', 'hi', gw);

test('sends digits and the key', async () => {
  const f = reply(200, { id: 'w' });
  expect(await send()).toEqual({ ok: true, id: 'w' });
  const [u, o] = f.mock.calls[0];
  expect(u).toBe('http://gw/send');
  expect(o.headers['X-Api-Key']).toBe('k');
  expect(JSON.parse(o.body)).toEqual({ phone: '628123456789', text: 'hi' });
});
test.each([[401, 'mismatch'], [503, 'not connected'], [500, 'boom']])('maps %i', async (s, m) => {
  reply(s, { error: 'boom' });
  expect((await send()).error).toMatch(m);
});
test('gateway down', async () => {
  down();
  expect((await send()).error).toMatch('offline');
  expect(await checkGatewayHealth(gw)).toEqual({ reachable: false, connected: false });
});
test('needs config', async () => { expect((await sendViaGateway('628123456789', 'hi', {})).error).toMatch('not configured'); });
