// Anti-spam spacing between messages, shared by the browser, the API routes and the cron worker.
export const MIN_COOLDOWN_MS = 60_000;
export const JITTER_MS = 30_000;
// A scheduled message this far past its time was missed and becomes "unscheduled".
export const GRACE_WINDOW_MS = 5 * 60_000;
export const TIMEFRAME_ERROR = 'scheduling_timeframe_error';

const jitter = (rng) => Math.floor(rng() * JITTER_MS);

// The pause after a send: 60 to 90 seconds. It is derived from the send time, not drawn again on
// every call, so browser and server agree and the countdown never jumps.
export const cooldownAfter = (sentMs) => MIN_COOLDOWN_MS + ((Math.imul(sentMs % 2147483647, 2654435761) >>> 0) % JITTER_MS);

const cooldownEnd = (sent) => {
  if (!sent.length) return 0;
  const last = Math.max(...sent);
  return last + cooldownAfter(last);
};

// The times already taken, from message rows. Imported chats were never sent by the app, so they do not count.
export function occupiedFrom(rows, excludeId) {
  const sent = [];
  const scheduled = [];
  const add = (list, iso) => { if (iso) list.push(Date.parse(iso)); };
  for (const m of rows) {
    if (m.imported) continue;
    // dispatched_at survives "Mark as draft", so a real send cannot be wiped to skip the pause.
    add(sent, m.dispatched_at);
    if (m.status === 'sent') add(sent, m.sent_at);
    if (m.id === excludeId) continue;
    if (m.send_error === 'sending') add(sent, m.updated_at);
    if (m.status === 'scheduled') add(scheduled, m.scheduled_at);
  }
  return { sent, scheduled };
}

export function getActiveSendCooldown(sent, nowMs = Date.now()) {
  const end = cooldownEnd(sent);
  const remainingMs = Math.max(0, end - nowMs);
  return { blocked: remainingMs > 0, remainingMs, nextAvailableAt: new Date(Math.max(end, nowMs)) };
}

export function isInsideCooldownWindow(candidateMs, { sent = [], scheduled = [] }, minGapMs = MIN_COOLDOWN_MS) {
  return candidateMs < cooldownEnd(sent) || [...sent, ...scheduled].some((t) => Math.abs(candidateMs - t) < minGapMs);
}

export function findNextAvailableSlot(desiredMs, { sent = [], scheduled = [] }, nowMs = Date.now(), rng = Math.random) {
  let candidate = Math.max(desiredMs, nowMs, cooldownEnd(sent));
  // Ascending, and the candidate only moves later, so one pass clears every reservation.
  for (const t of [...sent, ...scheduled].sort((a, b) => a - b)) {
    if (Math.abs(candidate - t) < MIN_COOLDOWN_MS) candidate = t + MIN_COOLDOWN_MS + jitter(rng);
  }
  return { scheduledAt: new Date(candidate), shiftedByMs: candidate - desiredMs };
}

// The first free whole minute, because the date picker cannot enter seconds.
export function earliestFreeMinute(desiredMs, occupied, nowMs = Date.now()) {
  let candidate = desiredMs;
  for (;;) {
    const slot = findNextAvailableSlot(candidate, occupied, nowMs, () => 0).scheduledAt.getTime();
    const minute = Math.ceil(Math.max(slot, nowMs + 1000) / 60000) * 60000;
    if (!isInsideCooldownWindow(minute, occupied)) return minute;
    candidate = minute;
  }
}

export function formatShiftDuration(shiftedByMs, lang = 'en') {
  const word = (n, en, id) => (lang === 'id' ? `${n} ${id}` : `${n} ${en}${n === 1 ? '' : 's'}`);
  const seconds = Math.max(1, Math.round(shiftedByMs / 1000));
  if (seconds < 120) return word(seconds, 'second', 'detik');
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return word(minutes, 'minute', 'menit');
  const rest = minutes % 60;
  return [word(Math.floor(minutes / 60), 'hour', 'jam'), rest && word(rest, 'minute', 'menit')].filter(Boolean).join(' ');
}
