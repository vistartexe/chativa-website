import { formatContact } from './wa.js';
import { shortId } from './notice.js';

// Rows of one save share created_at, so batch_pos keeps the order the recipients were entered in.
const byPosition = (a, b) => (a.batch_pos ?? 0) - (b.batch_pos ?? 0);

// One entry per single message or batch, in the order the rows arrive.
export function groupDrafts(messages) {
  const groups = new Map();
  for (const m of messages) {
    const key = m.batch_id || m.id;
    if (!groups.has(key)) groups.set(key, { key, batchId: m.batch_id || null, items: [], created_at: m.created_at });
    groups.get(key).items.push(m);
  }
  return [...groups.values()].map((g) => ({ ...g, isBatch: g.items.length > 1, items: g.items.sort(byPosition) }));
}

export const batchItems = (messages, batchId) => messages.filter((m) => m.batch_id === batchId && !m.imported).sort(byPosition);

export function formatBatchRecipients(items, names, t) {
  const first = items.slice(0, 2).map((m) => formatContact(names[m.phone_e164], m.phone_e164));
  if (items.length > 2) first.push(t('drafts.moreRecipients', { n: items.length - 2 }));
  return first.join(', ');
}

export const countBatchStatuses = (items) => ['draft', 'sent', 'scheduled', 'unscheduled']
  .map((status) => ({ status, count: items.filter((m) => m.status === status).length }))
  .filter((x) => x.count > 0);

export function formatBatchIds(items, t) {
  const ids = items.slice(0, 2).map((m) => `#${shortId(m.id)}`);
  if (items.length > 2) ids.push(t('drafts.moreRecipients', { n: items.length - 2 }));
  return ids.join(', ');
}

// A duplicate has exactly the same set of (number, text) pairs as a stored draft or batch.
export function isDuplicateDraft(rows, targets) {
  const key = (list) => JSON.stringify(list.map(([phone, text]) => `${phone}\n${text.trim()}`).sort());
  const wanted = key(targets.map((x) => [x.phone, x.text]));
  return groupDrafts(rows.filter((m) => m.status === 'draft' && !m.imported))
    .some((g) => key(g.items.map((m) => [m.phone_e164, m.final_text])) === wanted);
}
