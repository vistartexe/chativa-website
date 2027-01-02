// Every toast, log row and Compose banner has a tone: success (green), info (blue), warning (orange) or error (red).
const tones = {
  success: ['note.draftSaved', 'note.batchSaved', 'note.sent', 'note.settingsSaved', 'contacts.added', 'profiles.added', 'profiles.rewritten', 'training.imported', 'reminders.on'],
  info: ['note.scheduled', 'note.shifted', 'note.writingRules', 'note.already', 'send.copied', 'reminders.off', 'logs.itemUnavailable'],
  warning: ['note.markedDraft', 'note.edited', 'note.cancelled', 'note.cooldownWait', 'note.cooldownConflict', 'send.wait', 'schedule.gatewayOffline', 'contacts.edited', 'profiles.edited', 'contacts.badPhone', 'contacts.duplicate',
    'profiles.duplicate', 'training.nothingToExport', 'compose.needNumber', 'Write what the message should say.', 'Pick a time in the future.'],
};
const toneOf = Object.fromEntries(Object.entries(tones).flatMap(([tone, keys]) => keys.map((key) => [key, tone])));

// Takes a key, [key, vars] or { tone, text, field, target }. Anything unlisted, such as a server or database error, is an error.
// target ({ kind, id }) is what clicking the log entry opens.
export function notice(input) {
  const o = typeof input === 'string' || Array.isArray(input) ? { text: input } : { ...input };
  if (typeof o.text === 'string' && /TypeError|Failed to fetch|NetworkError|Load failed/.test(o.text)) o.text = 'common.noServer';
  o.text ||= 'common.noServer';
  const key = [].concat(o.text)[0];
  return { tone: o.tone || toneOf[key] || 'error', msg: o.text, field: o.field, ...(o.target && { target: o.target }) };
}

// "(Variable Table) The first line needs a column named phone."
export const noticeText = (t, { msg, field }) => (field ? `(${t(...[].concat(field))}) ` : '') + t(...[].concat(msg));

// The short number that identifies a message in notifications and logs.
export const shortId = (id) => String(id).slice(0, 6).toUpperCase();
