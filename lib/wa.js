import { parsePhoneNumberFromString } from 'libphonenumber-js';
export const normalize = (raw, country = 'ID') => {
  const p = parsePhoneNumberFromString(raw, country);
  return p?.isValid() ? p.number.slice(1) : null;
};
export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
export const isLong = (text) => encodeURIComponent(text).length > 1800;
export const mask = (t = '') => t.replace(/\S+@\S+\.\w+/g, '[email]').replace(/\+?\d[\d\s().-]{5,}\d/g, '[number]');
export const approved = (m) => m.use_for_training && ['ready', 'sent', 'archived'].includes(m.status);
