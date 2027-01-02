import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
function key() {
  const k = Buffer.from(process.env.INTEGRATIONS_ENCRYPTION_KEY || '', 'base64');
  if (k.length !== 32) throw new Error('INTEGRATIONS_ENCRYPTION_KEY must be 32 bytes in base64.');
  return k;
}
// context (user and column) is authenticated, so a value copied to another row or column will not open.
export function encrypt(text, context) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join(':');
}
export function decrypt(payload, context) {
  const [iv, tag, body] = payload.split(':').map((p) => Buffer.from(p, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv, { authTagLength: 16 }).setAAD(Buffer.from(context));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString('utf8');
}
