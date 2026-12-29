import { test, expect } from 'vitest';
import { parseCsv, fill } from './batch.js';
test('reads CSV with quotes and semicolons', () => {
  expect(parseCsv('phone;Name;company\r\n0812;"Sari; S";"PT ""A"""\n')).toEqual([{ phone: '0812', name: 'Sari; S', company: 'PT "A"' }]);
});
test('fills fields and reports missing ones', () => {
  expect(fill('Hi {{name}} at {{ company }}', { name: 'Sari' })).toEqual({ text: 'Hi Sari at {{ company }}', missing: ['company'] });
});

test('a header written as {{placeholders}} works like plain names', () => {
  expect(parseCsv('{{phone}},{{ Name }},{{company}}\n0812,Sari,Toko Maju')).toEqual([{ phone: '0812', name: 'Sari', company: 'Toko Maju' }]);
});
