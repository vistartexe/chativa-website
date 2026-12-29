import { parsePhoneNumberFromString } from 'libphonenumber-js';
// Dial codes offered in Settings and beside phone inputs.
export const countries = { ID: 62, MY: 60, SG: 65, AU: 61, IN: 91, GB: 44, US: 1 };
export const normalize = (raw, country = 'ID') => {
  const p = parsePhoneNumberFromString(raw, country);
  return p?.isValid() ? p.number.slice(1) : null;
};
export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
export const isLong = (text) => encodeURIComponent(text).length > 1800;
export const mask = (t = '') => t.replace(/\S+@\S+\.\w+/g, '[email]').replace(/\+?\d[\d\s().-]{5,}\d/g, '[number]');
export const approved = (m) => m.use_for_training && ['ready', 'sent', 'archived'].includes(m.status);
