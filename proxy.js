import { NextResponse } from 'next/server';
import { server } from './lib/server';
export async function proxy(req) {
  // Collect every cookie write, so whichever response we return (page or redirect) carries them.
  const cookies = new Map();
  // Supabase sends its no-cache headers only with the first write.
  const headers = {};
  const sb = server(() => req.cookies.getAll(), (list, extra) => {
    list.forEach((c) => { req.cookies.set(c.name, c.value); cookies.set(c.name, c); });
    Object.assign(headers, extra);
  });
  const { data: { user } } = await sb.auth.getUser();
  const path = req.nextUrl.pathname;
  const to = !user && path !== '/login' ? '/login' : user && path === '/login' ? '/' : null;
  const res = to ? NextResponse.redirect(new URL(to, req.url)) : NextResponse.next({ request: req });
  cookies.forEach((c) => res.cookies.set(c.name, c.value, c.options));
  Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}
export const config = { matcher: ['/((?!_next|api|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'] };
