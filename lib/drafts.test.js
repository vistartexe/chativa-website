import { expect, test } from 'vitest';
import { groupDrafts, batchItems, formatBatchRecipients, countBatchStatuses } from './drafts.js';

const row = (id, batch_id, batch_pos, status = 'draft') => ({ id, batch_id, batch_pos, status, phone_e164: `62812000000${id}`, created_at: `t-${batch_id || id}` });

test('groups batches in list order and recipients in entry order', () => {
  const got = groupDrafts([row(1, null, null), row(3, 'b', 1), row(2, 'b', 0), row(4, null, null)]);
  expect(got.map((g) => [g.key, g.isBatch, g.items.map((m) => m.id)])).toEqual([[1, false, [1]], ['b', true, [2, 3]], [4, false, [4]]]);
});

test('a batch with one row left is shown as a single message', () => {
  expect(groupDrafts([row(1, 'b', 2)])[0].isBatch).toBe(false);
});

test('finds the rows of one batch, leaving out imports', () => {
  const rows = [row(2, 'b', 1), row(1, 'b', 0), { ...row(3, 'b', 2), imported: true }, row(4, null, null)];
  expect(batchItems(rows, 'b').map((m) => m.id)).toEqual([1, 2]);
});

test('lists two recipients, then the number of others', () => {
  const t = (key, { n }) => `+${n} more`;
  const items = [1, 2, 3, 4].map((i) => row(i, 'b', i));
  const names = { 628120000001: 'Sari' };
  expect(formatBatchRecipients(items.slice(0, 2), names, t)).toBe('Sari (+628120000001), +628120000002');
  expect(formatBatchRecipients(items, names, t)).toBe('Sari (+628120000001), +628120000002, +2 more');
});

test('counts statuses in a fixed order and skips empty ones', () => {
  expect(countBatchStatuses([row(1, 'b', 0, 'scheduled'), row(2, 'b', 1), row(3, 'b', 2)])).toEqual([{ status: 'draft', count: 2 }, { status: 'scheduled', count: 1 }]);
});

test('counts unscheduled last', () => {
  expect(countBatchStatuses([row(1, 'b', 0, 'unscheduled'), row(2, 'b', 1, 'sent')])).toEqual([{ status: 'sent', count: 1 }, { status: 'unscheduled', count: 1 }]);
});

import { formatBatchIds, isDuplicateDraft } from './drafts.js';
test('lists two ids, then a count', () => {
  expect(formatBatchIds([row(1), row(2), row(3)], (key, v) => `+${v.n} more`)).toBe('#1, #2, +1 more');
});
test('a duplicate needs the same numbers and text', () => {
  const rows = [{ ...row(1), final_text: 'Hi' }];
  expect(isDuplicateDraft(rows, [{ phone: '628120000001', text: 'Hi ' }])).toBe(true);
  expect(isDuplicateDraft(rows, [{ phone: '628120000001', text: 'Hello' }])).toBe(false);
  expect(isDuplicateDraft(rows, [{ phone: '628120000002', text: 'Hi' }])).toBe(false);
});
