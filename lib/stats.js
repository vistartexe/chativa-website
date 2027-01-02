import { groupDrafts } from './drafts.js';
import { approved } from './wa.js';
const average = (list) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;

// What a style profile shows as approved: messages that were sent or imported.
export const countApprovedMessagesForProfile = (messages, profileId) => messages.filter((m) =>
  m.style_profile_id === profileId && (m.status === 'sent' || m.status === 'imported' || m.imported === true)).length;

export function summary(messages, contacts = [], profiles = [], now = new Date()) {
  const own = messages.filter((m) => !m.imported);
  const day = (v) => new Date(v).toLocaleDateString('en-CA');
  const dailyActivity = [6, 5, 4, 3, 2, 1, 0].map((ago) => {
    const date = new Date(now);
    date.setDate(date.getDate() - ago);
    const key = day(date);
    return { date: key, created: own.filter((m) => day(m.created_at) === key).length,
      sent: own.filter((m) => m.status === 'sent' && m.sent_at && day(m.sent_at) === key).length };
  });
  const batches = groupDrafts(own).filter((g) => g.isBatch);
  const sentRows = own.filter((m) => m.status === 'sent');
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
    batchCount: batches.length,
    avgBatchSize: average(batches.map((g) => g.items.length)),
    singleCount: own.length - batches.reduce((n, g) => n + g.items.length, 0),
    total: own.length,
    next: own.find((m) => m.status === 'scheduled' && m.scheduled_at === upcoming[0]) || null,
    dailyActivity,
    sentLast7d: dailyActivity.reduce((n, d) => n + d.sent, 0),
    statusBreakdown: ['sent', 'scheduled', 'draft', 'unscheduled'].map((status) => ({ status, count: count(status), share: own.length ? count(status) / own.length : 0 })),
    uniqueRecipients: new Set(sentRows.map((m) => m.phone_e164)).size,
    trainingRate: own.length ? own.filter((m) => m.use_for_training === true).length / own.length : null,
    avgChars: average(own.filter((m) => m.status === 'sent' || m.status === 'draft').map((m) => (m.final_text || '').length)),
    profileBreakdown: profiles.map((p) => {
      const trainable = training.filter((m) => m.style_profile_id === p.id).length;
      return { id: p.id, name: p.name, trainable, progress: Math.min(trainable / 10, 1), ready: trainable >= 10 || Boolean(p.rules?.trim()) };
    }).sort((a, b) => b.trainable - a.trainable).slice(0, 5),
    trainingCount: training.length,
    importedCount: training.filter((m) => m.imported).length,
    // Times over an hour are left out: the tab was probably idle.
    seconds: average(own.map((m) => m.compose_duration_ms).filter((t) => t > 0 && t < 3600000).map((t) => t / 1000)),
  };
}
