import { session } from './gemini';
export { urlFields, fieldNames as fields } from './integration-fields';
export const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export async function currentUser() {
  const sb = await session();
  return sb ? (await sb.auth.getUser()).data.user : null;
}
