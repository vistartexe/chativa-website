import { test, expect } from 'vitest';
import { editRatio, summary } from './stats.js';
test('dashboard numbers', () => {
  expect(editRatio('abcd', 'abXd')).toBe(0.25);
  const base = { generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z' };
  const s = summary([{ ...base, status: 'draft' }, { ...base, status: 'sent', compose_duration_ms: 4000 }, { ...base, status: 'archived', imported: true }]);
  expect(s).toMatchObject({ pending: 1, sent: 1, openRate: 0.5, seconds: 4 });
});
import { countApprovedMessagesForProfile } from './stats.js';
test('approved messages are the sent and imported ones of that profile', () => {
  const rows = ['sent', 'imported', 'draft', 'scheduled', 'unscheduled', 'failed'].map((status) => ({ style_profile_id: 'p', status }));
  rows.push({ style_profile_id: 'p', status: 'draft', imported: true }, { style_profile_id: 'other', status: 'sent' });
  expect(countApprovedMessagesForProfile(rows, 'p')).toBe(3);
});
test('unscheduled is counted on its own, not as pending', () => {
  const base = { generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z' };
  expect(summary([{ ...base, status: 'unscheduled' }, { ...base, status: 'scheduled' }])).toMatchObject({ unscheduled: 1, pending: 1, sent: 0 });
});
