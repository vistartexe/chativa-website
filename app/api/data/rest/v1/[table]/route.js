import { currentUser } from '../../../../../../lib/integrations';
import { userConfig } from '../../../../../../lib/user-config';
import { scopedFetch } from '../../../../../../lib/scoped-fetch';

const tables = ['messages', 'contacts', 'style_profiles', 'user_settings'];
// The browser's database requests, forwarded to the signed-in user's own project. Keys stay on the server.
async function forward(req, { params }) {
  const user = await currentUser();
  if (!user) return Response.json({ message: 'integrations.signIn' }, { status: 401 });
  const { table } = await params;
  if (!tables.includes(table)) return new Response(null, { status: 404 });
  const { supabaseUrl, serviceKey } = await userConfig(user.id);
  if (!supabaseUrl || !serviceKey) return Response.json({ message: 'integrations.notConnected' }, { status: 409 });
  const headers = new Headers({ apikey: serviceKey, Authorization: `Bearer ${serviceKey}` });
  for (const h of ['accept', 'content-type', 'prefer']) if (req.headers.get(h)) headers.set(h, req.headers.get(h));
  const body = ['POST', 'PATCH'].includes(req.method) ? await req.text() : undefined;
  const r = await scopedFetch(user.id)(`${supabaseUrl}/rest/v1/${table}${new URL(req.url).search}`, { method: req.method, headers, body });
  return new Response(r.status === 204 ? null : await r.arrayBuffer(), { status: r.status, headers: { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' } });
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
