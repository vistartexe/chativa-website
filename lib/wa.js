import { parsePhoneNumberFromString } from 'libphonenumber-js';
// Dial codes offered in Settings and beside phone inputs.
export const countries = { ID: 62, MY: 60, SG: 65, AU: 61, IN: 91, GB: 44, US: 1 };
export const normalize = (raw, country = 'ID') => {
  const p = parsePhoneNumberFromString(String(raw ?? ''), country);
  return p?.isValid() ? p.number.slice(1) : null;
};
// Every Compose phone row is read with its own country. Numbers keep the order entered, without repeats.
export function collectPhones(rows) {
  const phones = new Set();
  const bad = [];
  rows.forEach(({ value, country, selected = [] }, i) => {
    selected.forEach((c) => phones.add(c.phone_e164));
    const wrong = [];
    for (const raw of value.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)) {
      const phone = normalize(raw, country);
      if (phone) phones.add(phone);
      else wrong.push(raw);
    }
    if (wrong.length) bad.push({ row: i + 1, list: wrong });
  });
  return { phones: [...phones], bad };
}
// Example formats shown under the Compose phone field: [dashed, local, international].
const formats = {
  62: ['08XX-XXXX-XXXX', '08XXXXXXXXXX', '6281XXXXXXXXX'],
  60: ['01XX-XXXX-XXXX', '01XXXXXXXXXX', '601XXXXXXXXX'],
  65: ['8XXX-XXXX', '8XXXXXXX', '658XXXXXXX'],
  1: ['201-555-XXXX', '201555XXXX', '1201555XXXX'],
  44: ['07XXX-XXXXXX', '07XXXXXXXXX', '447XXXXXXXXX'],
  61: ['04XX-XXX-XXX', '04XXXXXXXX', '614XXXXXXXX'],
  81: ['090-XXXX-XXXX', '090XXXXXXXX', '8190XXXXXXXX'],
  91: ['98XXX-XXXXX', '98XXXXXXXX', '9198XXXXXXXX'],
};
// Takes an ISO code from `countries` ('ID') or a bare dial code (62).
export function getPhoneFormatExamples(countryCode) {
  const dial = countries[countryCode] ?? countryCode;
  const [dashed, local, intl] = formats[dial] || ['0XXX-XXXX-XXXX', '0XXXXXXXXXX', `${dial}XXXXXXXXXX`];
  return { dashed, local, intl };
}
export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
export const isLong = (text) => encodeURIComponent(text).length > 1800;
export const mask = (t = '') => t.replace(/\S+@\S+\.\w+/g, '[email]').replace(/\+?\d[\d\s().-]{5,}\d/g, '[number]');
export const formatContact = (name, phone) => name ? `${name} (+${phone})` : `+${phone}`;
export const approved = (m) => m.use_for_training && ['sent'].includes(m.status);
// Longest dial code first, so a short code never shadows a longer one.
const byDialLength = Object.entries(countries).sort((a, b) => String(b[1]).length - String(a[1]).length);
export const detectCountryFromE164 = (phone = '') => byDialLength.find(([, dial]) => phone.replace(/^\+/, '').startsWith(String(dial)))?.[0] ?? null;
// True when every number already typed (comma separated) is valid; an empty field is valid.
export const validatePhoneInputChunk = (raw, country) => raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).every((s) => normalize(s, country));

// The country code is fixed while the number field holds anything.
export const isCountryLocked = (value) => String(value || '').trim().length > 0;
// A number that carries its own calling code. Bare digits that read as a local number in `fallback` stay local.
export function parseExplicitCountryPhone(raw = '', fallback) {
  const s = String(raw ?? '').trim();
  const digits = s.replace(/\D/g, '');
  const plus = s.startsWith('+') || s.startsWith('00');
  if (!digits || (!plus && digits.startsWith('0'))) return null;
  const local = !plus && fallback && normalize(s, fallback);
  if (local && local !== digits) return null;
  const p = parsePhoneNumberFromString(`+${s.startsWith('00') ? digits.slice(2) : digits}`);
  return p?.isValid() ? { phone: p.number.slice(1), country: p.country, dial: p.countryCallingCode } : null;
}
