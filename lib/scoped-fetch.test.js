import { test, expect, vi } from 'vitest';
import { scopedFetch } from './scoped-fetch.js';
test('every request is limited to its owner', async () => {
  const f = vi.fn(async () => new Response());
  vi.stubGlobal('fetch', f);
  await scopedFetch('me')('https://x.test/rest/v1/messages?user_id=eq.other', { method: 'DELETE' });
  expect(f.mock.calls[0][0].searchParams.getAll('user_id')).toEqual(['eq.other', 'eq.me']);
  await scopedFetch('me')('https://x.test/rest/v1/messages', { method: 'POST', body: '[{"user_id":"other"}]' });
  expect(JSON.parse(f.mock.calls[1][1].body)).toEqual([{ user_id: 'me' }]);
  vi.unstubAllGlobals();
});
