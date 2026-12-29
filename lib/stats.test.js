import { test, expect } from 'vitest';
import { editRatio, summary } from './stats.js';
test('dashboard numbers', () => {
  expect(editRatio('abcd', 'abXd')).toBe(0.25);
  const base = { generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z' };
  const s = summary([{ ...base, status: 'draft', remind_at: '2026-01-01' }, { ...base, status: 'sent', compose_duration_ms: 4000 }, { ...base, status: 'archived', imported: true }]);
  expect(s).toMatchObject({ pending: 1, sent: 1, due: 1, openRate: 0.5, seconds: 4 });
});
