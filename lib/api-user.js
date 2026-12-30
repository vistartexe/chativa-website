import { cookies } from 'next/headers';
import { server } from './server';
export async function session() {
  const jar = await cookies();
  const sb = server(() => jar.getAll(), (list) => list.forEach((c) => jar.set(c.name, c.value, c.options)));
  const { data: { user } } = await sb.auth.getUser();
  return user && sb;
}
export const fail = (error, status = 400) => Response.json({ error }, { status });
