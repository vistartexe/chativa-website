import { expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy';
import { server } from './server';

vi.mock('./server', () => ({ server: vi.fn() }));

// Fakes Supabase writing the session cookie twice while it checks the user.
const run = (path, user) => {
  server.mockImplementation((getAll, setAll) => ({ auth: { getUser: async () => {
    setAll([{ name: 'first', value: '1', options: {} }], { 'Cache-Control': 'private, no-store' });
    setAll([{ name: 'second', value: '2', options: {} }], {});
    return { data: { user } };
  } } }));
  return proxy(new NextRequest(`http://localhost${path}`));
};

test.each([
  ['/', { id: 'u' }, null],
  ['/login', { id: 'u' }, 'http://localhost/'],
  ['/', null, 'http://localhost/login'],
  ['/login', null, null],
])('%s keeps session cookies and no-cache headers (user: %j)', async (path, user, location) => {
  const res = await run(path, user);
  expect(res.headers.get('location')).toBe(location);
  expect(res.cookies.get('first')?.value).toBe('1');
  expect(res.cookies.get('second')?.value).toBe('2');
  expect(res.headers.get('cache-control')).toBe('private, no-store');
});
