// Indonesian shows dd/mm/yyyy and WIB, so it is pinned to Jakarta time. English uses the device's zone.
const fmt = (iso, locale, options) => new Date(iso).toLocaleString(locale, options);
export const formatDate = (iso, lang) => lang === 'id'
  ? fmt(iso, 'en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric' })
  : fmt(iso, 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const formatTime = (iso, lang) => lang === 'id'
  ? `${fmt(iso, 'en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} WIB`
  : fmt(iso, 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
export const formatDateTime = (iso, lang) => `${formatDate(iso, lang)}, ${formatTime(iso, lang)}`;
