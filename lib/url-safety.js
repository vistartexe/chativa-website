import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
const blocked = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) blocked.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(a, n, 'ipv6');

// The URL when it is public HTTPS, otherwise null. Outbound requests must also refuse redirects.
export async function safeUrl(input, resolve = (host) => lookup(host, { all: true })) {
  let url;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const list = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolve(host).catch(() => []);
  const ok = list.length && list.every(({ address, family }) => !blocked.check(address, family === 6 ? 'ipv6' : 'ipv4'));
  return ok ? url.href.replace(/\/$/, '') : null;
}
