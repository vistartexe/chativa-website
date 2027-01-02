import { test, expect } from 'vitest';
import { editRatio, summary } from './stats.js';
test('dashboard numbers', () => {
  expect(editRatio('abcd', 'abXd')).toBe(0.25);
  const base = { generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z' };
  const s = summary([{ ...base, status: 'draft' }, { ...base, status: 'sent', compose_duration_ms: 4000 }, { ...base, status: 'archived', imported: true }]);
  expect(s).toMatchObject({ draft: 1, sent: 1, deliveryRate: 0.5, seconds: 4 });
});
import { countApprovedMessagesForProfile } from './stats.js';
test('approved messages are the sent and imported ones of that profile', () => {
  const rows = ['sent', 'imported', 'draft', 'scheduled', 'unscheduled', 'failed'].map((status) => ({ style_profile_id: 'p', status }));
  rows.push({ style_profile_id: 'p', status: 'draft', imported: true }, { style_profile_id: 'other', status: 'sent' });
  expect(countApprovedMessagesForProfile(rows, 'p')).toBe(3);
});
test('each status is counted on its own', () => {
  const base = { generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z' };
  expect(summary([{ ...base, status: 'unscheduled' }, { ...base, status: 'scheduled' }])).toMatchObject({ unscheduled: 1, scheduled: 1, draft: 0, sent: 0 });
});

test('pipeline, batch and training numbers', () => {
  const m = (id, extra) => ({ id, generated_text: 'a', final_text: 'a', created_at: '2026-12-29T10:00:00Z', use_for_training: true, ...extra });
  const s = summary([
    m('1', { status: 'scheduled', scheduled_at: '2027-01-05T10:00:00Z', batch_id: 'b' }),
    m('2', { status: 'scheduled', scheduled_at: '2027-01-04T10:00:00+07:00', batch_id: 'b' }),
    m('3', { status: 'sent', batch_id: 'one-left' }),
    m('4', { status: 'sent', use_for_training: false }),
    m('5', { status: 'sent', imported: true }),
    m('6', { status: 'draft' }),
  ]);
  expect(s).toMatchObject({ draft: 1, scheduled: 2, sent: 2, unscheduled: 0, deliveryRate: 0.4, batchCount: 1,
    nextScheduledAt: '2027-01-04T10:00:00+07:00', trainingCount: 2, importedCount: 1 });
  expect(summary([])).toMatchObject({ draft: 0, deliveryRate: null, nextScheduledAt: null, batchCount: 0, trainingCount: 0, seconds: null });
});
