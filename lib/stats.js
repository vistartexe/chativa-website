import { groupDrafts } from './drafts.js';
import { approved } from './wa.js';
export function editRatio(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = next;
  }
  return prev[b.length] / Math.max(a.length, b.length, 1);
}
const average = (list) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;

// What a style profile shows as approved: messages that were sent or imported.
export const countApprovedMessagesForProfile = (messages, profileId) => messages.filter((m) =>
  m.style_profile_id === profileId && (m.status === 'sent' || m.status === 'imported' || m.imported === true)).length;

export function summary(messages) {
  const own = messages.filter((m) => !m.imported);
  const weeks = {};
  for (const m of own.filter((x) => x.generated_text)) {
    const d = new Date(m.created_at);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    (weeks[d.toLocaleDateString('en-CA')] ||= []).push(editRatio(m.generated_text, m.final_text));
  }
  const count = (status) => own.filter((m) => m.status === status).length;
  const upcoming = own.filter((m) => m.status === 'scheduled' && m.scheduled_at).map((m) => m.scheduled_at)
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  // What the AI learns from: sent and imported messages ticked "Use for training".
  const training = messages.filter(approved);
  return {
    draft: count('draft'),
    scheduled: count('scheduled'),
    sent: count('sent'),
    unscheduled: count('unscheduled'),
    nextScheduledAt: upcoming[0] || null,
    deliveryRate: own.length ? count('sent') / own.length : null,
    batchCount: groupDrafts(own).filter((g) => g.isBatch).length,
    trainingCount: training.length,
    importedCount: training.filter((m) => m.imported).length,
    // Times over an hour are left out: the tab was probably idle.
    seconds: average(own.map((m) => m.compose_duration_ms).filter((t) => t > 0 && t < 3600000).map((t) => t / 1000)),
    weeks: Object.keys(weeks).sort().slice(-8).map((week) => ({ week, edited: average(weeks[week]) })),
  };
}
