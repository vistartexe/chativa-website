import { test, expect } from 'vitest';
import { normalize, waLink, mask } from './wa.js';
test('phones and links', () => {
  expect(normalize('0812-3456-7890')).toBe('6281234567890');
  expect(normalize('12')).toBeNull();
  expect(normalize('012-345 6789', 'MY')).toBe('60123456789');
  expect(waLink('62812', 'Hi & bye')).toBe('https://wa.me/62812?text=Hi%20%26%20bye');
  expect(mask('a@b.com 0812 3456 7890')).toBe('[email] [number]');
});
import { approved, getPhoneFormatExamples } from './wa.js';
test('phone format examples follow the country', () => {
  expect(getPhoneFormatExamples('ID')).toEqual({ dashed: '08XX-XXXX-XXXX', local: '08XXXXXXXXXX', intl: '6281XXXXXXXXX' });
  expect(getPhoneFormatExamples('US')).toEqual(getPhoneFormatExamples(1));
  expect(getPhoneFormatExamples(49).intl).toBe('49XXXXXXXXXX');
});
test('only approved, included messages train', () => {
  expect(approved({ use_for_training: true, status: 'sent' })).toBe(true);
  expect(approved({ use_for_training: true, status: 'draft' })).toBe(false);
  expect(approved({ use_for_training: false, status: 'sent' })).toBe(false);
});
import { collectPhones } from './wa.js';
test('mixes countries into one list without repeats', () => {
  const got = collectPhones([
    { country: 'ID', value: '0812-3456-7890, 12' },
    { country: 'SG', value: '8123 4567; +62 812 3456 7890' },
    { country: 'US', value: '201-555-0123\nabc' },
    { country: 'ID', value: '' },
  ]);
  expect(got.phones).toEqual(['6281234567890', '6581234567', '12015550123']);
  expect(got.bad).toEqual([{ row: 1, list: ['12'] }, { row: 3, list: ['abc'] }]);
});

import { detectCountryFromE164, validatePhoneInputChunk } from './wa.js';
test('picker helpers', () => {
  expect(detectCountryFromE164('6281234567890')).toBe('ID');
  expect(detectCountryFromE164('999')).toBe(null);
  expect(validatePhoneInputChunk('0812-3456-7890, ', 'ID')).toBe(true);
  expect(validatePhoneInputChunk('0812-3456-7890, 12', 'ID')).toBe(false);
  expect(collectPhones([{ value: '0812-3456-7890', country: 'ID', selected: [{ phone_e164: '6281234567890' }] }]).phones).toEqual(['6281234567890']);
});

import { isCountryLocked } from './wa.js';
test('the country code locks only while the number field has text', () => {
  expect(['', '  ', undefined].some(isCountryLocked)).toBe(false);
  expect(isCountryLocked('0')).toBe(true);
});
