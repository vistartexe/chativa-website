import { NextResponse } from 'next/server';
import { server } from './lib/server';
export async function proxy(req) {
  let res = NextResponse.next({ request: req });
  const sb = server(() => req.cookies.getAll(), (list) => {
    list.forEach((c) => req.cookies.set(c.name, c.value));
    res = NextResponse.next({ request: req });
    list.forEach((c) => res.cookies.set(c.name, c.value, c.options));
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!user && req.nextUrl.pathname !== '/login') return NextResponse.redirect(new URL('/login', req.url));
  if (user && req.nextUrl.pathname === '/login') return NextResponse.redirect(new URL('/', req.url));
  return res;
}
export const config = { matcher: ['/((?!_next|api|favicon.ico).*)'] };
