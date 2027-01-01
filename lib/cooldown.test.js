import { expect, test } from 'vitest';
import { cooldownAfter, occupiedFrom, getActiveSendCooldown, isInsideCooldownWindow, findNextAvailableSlot, earliestFreeMinute, formatShiftDuration } from './cooldown.js';

const now = Date.parse('2027-01-01T10:00:00Z');
const half = () => 0.5; // 15 seconds of jitter

test('the pause after a send is 60 to 90 seconds and always the same for one send', () => {
  const pauses = Array.from({ length: 500 }, (_, i) => cooldownAfter(now + i * 997));
  expect(Math.min(...pauses)).toBeGreaterThanOrEqual(60000);
  expect(Math.max(...pauses)).toBeLessThan(90000);
  expect(new Set(pauses).size).toBeGreaterThan(400);
  expect(cooldownAfter(now)).toBe(cooldownAfter(now));
});

test('blocks after the latest send and clears once the pause has passed', () => {
  const sent = [now - 500000, now - 10000];
  const pause = cooldownAfter(now - 10000);
  expect(getActiveSendCooldown(sent, now)).toMatchObject({ blocked: true, remainingMs: pause - 10000 });
  expect(getActiveSendCooldown(sent, now - 10000 + pause).blocked).toBe(false);
  expect(getActiveSendCooldown([], now).blocked).toBe(false);
});

test('a free time is left alone', () => {
  const slot = findNextAvailableSlot(now + 600000, { scheduled: [now + 300000] }, now, half);
  expect(slot).toEqual({ scheduledAt: new Date(now + 600000), shiftedByMs: 0 });
});

test('a colliding time moves past the reservation by 60s plus jitter, and cascades', () => {
  const t = now + 600000;
  expect(findNextAvailableSlot(t, { scheduled: [t] }, now, half).shiftedByMs).toBe(75000);
  // Three back-to-back reservations: the new one lands after the last.
  const slot = findNextAvailableSlot(t, { scheduled: [t + 150000, t, t + 75000] }, now, half);
  expect(slot.scheduledAt.getTime()).toBe(t + 225000);
  expect(isInsideCooldownWindow(slot.scheduledAt.getTime(), { scheduled: [t, t + 75000, t + 150000] })).toBe(false);
});

test('a send just made pushes an earlier time past its pause', () => {
  const end = now + cooldownAfter(now);
  expect(isInsideCooldownWindow(now + 5000, { sent: [now] })).toBe(true);
  expect(findNextAvailableSlot(now + 5000, { sent: [now] }, now, half).scheduledAt.getTime()).toBe(end);
});

test('suggests a free whole minute', () => {
  const t = now + 600000;
  const occupied = { scheduled: [t, t + 70000] };
  const minute = earliestFreeMinute(t, occupied, now);
  expect(minute % 60000).toBe(0);
  expect(minute).toBeGreaterThan(t);
  expect(isInsideCooldownWindow(minute, occupied)).toBe(false);
});

test('takes send and schedule times from rows, leaving out imports and the row being changed', () => {
  const at = (ms) => new Date(ms).toISOString();
  const rows = [
    { id: 1, status: 'sent', sent_at: at(now) },
    { id: 2, status: 'sent', sent_at: at(now + 1), imported: true },
    { id: 3, status: 'draft', dispatched_at: at(now + 2) }, // sent, then marked as draft
    { id: 4, status: 'scheduled', scheduled_at: at(now + 3) },
    { id: 5, status: 'scheduled', scheduled_at: at(now + 4) },
    { id: 6, status: 'draft', send_error: 'sending', updated_at: at(now + 5) },
    { id: 7, status: 'draft', sent_at: null, updated_at: at(now + 6) },
  ];
  expect(occupiedFrom(rows, 5)).toEqual({ sent: [now, now + 2, now + 5], scheduled: [now + 3] });
});

test('writes a shift in seconds, minutes or hours, in both languages', () => {
  expect(formatShiftDuration(74000)).toBe('74 seconds');
  expect(formatShiftDuration(120000)).toBe('2 minutes');
  expect(formatShiftDuration(3900000)).toBe('1 hour 5 minutes');
  expect(formatShiftDuration(3600000)).toBe('1 hour');
  expect(formatShiftDuration(74000, 'id')).toBe('74 detik');
  expect(formatShiftDuration(120000, 'id')).toBe('2 menit');
  expect(formatShiftDuration(3900000, 'id')).toBe('1 jam 5 menit');
});

test.each([0, 10, 20, 30, 60])('a batch starting in %i minutes cascades around taken times', (minutes) => {
  for (const sent of [[], [now - 5000]]) { // without and with an active cooldown
    const base = now + minutes * 60000;
    const occupied = { sent, scheduled: [base + 120000] };
    for (let i = 0; i < 4; i++) occupied.scheduled.push(findNextAvailableSlot(base, occupied, now, half).scheduledAt.getTime());
    const all = [...sent, ...occupied.scheduled].sort((a, b) => a - b);
    all.slice(1).forEach((t, i) => expect(t - all[i]).toBeGreaterThanOrEqual(60000));
  }
});
