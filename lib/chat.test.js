import { test, expect } from 'vitest';
import { parseChat, anonymize } from './chat.js';
test('reads Android and iOS exports', () => {
  const got = parseChat('31/12/26, 23.59 - Messages are encrypted.\n31/12/26, 23.59 - Sari: Halo Budi\napa kabar?\n[12/31/26, 11:59:01 PM] Budi Santoso: Baik\n31/12/26 23.59 - Sari: <Media omitted>');
  expect(got).toEqual([{ sender: 'Sari', text: 'Halo Budi\napa kabar?' }, { sender: 'Budi Santoso', text: 'Baik' }]);
});
test('hides names, emails and numbers', () => {
  expect(anonymize('Halo Budi, email a@b.com. Budiman ok', ['Budi Santoso'])).toBe('Halo [name], email [email]. Budiman ok');
});
