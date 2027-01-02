import { test, expect } from 'vitest';
import { encrypt, decrypt } from './crypto.js';
import { safeUrl } from './url-safety.js';
test('encryption round-trips and rejects tampering or another context', () => {
  process.env.INTEGRATIONS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  const a = encrypt('secret', 'u:f');
  expect(decrypt(a, 'u:f')).toBe('secret');
  expect(encrypt('secret', 'u:f')).not.toBe(a);
  expect(() => decrypt(a, 'other:f')).toThrow();
  const [iv, tag] = a.split(':');
  expect(() => decrypt(`${iv}:${tag}:AAAAAAAA`, 'u:f')).toThrow();
});
test('only public HTTPS addresses pass', async () => {
  const to = (address) => async () => [{ address, family: address.includes(':') ? 6 : 4 }];
  expect(await safeUrl('https://example.com/', to('93.184.216.34'))).toBe('https://example.com');
  for (const bad of ['http://example.com', 'https://u:p@example.com', 'nonsense']) expect(await safeUrl(bad, to('93.184.216.34'))).toBeNull();
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fd00::1']) expect(await safeUrl('https://x.test', to(ip))).toBeNull();
  expect(await safeUrl('https://[::1]/')).toBeNull();
});
