import { test, expect } from 'vitest';
import { parseCsv, fill, parseVariableList, buildCsvTemplate, recipients, headerVariables } from './batch.js';
import { countries, normalize } from './wa.js';

test('variable lists accept plain and braced names', () => {
  expect(parseVariableList('name, {{ company }}, {{name}}, phone, order id')).toEqual(['name', 'company', 'order_id']);
  expect(parseVariableList('{{a}}{{b}}')).toEqual(['a', 'b']);
});

test('the CSV template re-uploads cleanly for every country', () => {
  for (const country of Object.keys(countries)) {
    const rows = parseCsv(buildCsvTemplate([], country));
    expect(recipients(rows, 'Hi {{name}} of {{company}}', country)[0].problem, country).toBe('');
    expect(normalize(rows[0].phone, country), country).not.toBeNull();
  }
  expect(buildCsvTemplate(['city'], 'ID')).toBe('phone,city\n0812-3456-7890,Sample city\n');
});

test('flags bad, duplicate and incomplete rows', () => {
  const rows = [{ phone: '081234567890' }, { phone: '6281234567890' }, { phone: '12' }, { phone: '081234567891' }];
  expect(recipients(rows, 'Hi {{name}}', 'ID', { 6281234567890: 'Sari' }).map((r) => r.problem)).toEqual(['', 'duplicate', 'badPhone', 'missing']);
});
test('reads CSV with quotes and semicolons', () => {
  expect(parseCsv('phone;Name;company\r\n0812;"Sari; S";"PT ""A"""\n')).toEqual([{ phone: '0812', name: 'Sari; S', company: 'PT "A"' }]);
});
test('fills fields and reports missing ones', () => {
  expect(fill('Hi {{name}} at {{ company }}', { name: 'Sari' })).toEqual({ text: 'Hi Sari at {{ company }}', missing: ['company'] });
});

test('a header written as {{placeholders}} works like plain names', () => {
  expect(parseCsv('{{phone}},{{ Name }},{{company}}\n0812,Sari,Toko Maju')).toEqual([{ phone: '0812', name: 'Sari', company: 'Toko Maju' }]);
});

test('the variable table header gives names that match its rows', () => {
  const table = '\nphone,name,order id\n0812-3456-7890,Sari,A1';
  expect(headerVariables(table)).toEqual(['name', 'order_id']);
  expect(fill('{{name}} {{order_id}}', parseCsv(table)[0]).text).toBe('Sari A1');
  expect(headerVariables('')).toEqual([]);
});

import { hasPhoneHeader as hp, analyzeTableRecipients as an, formatValidRecipients as fv } from './batch.js';
test('phone header, country lock and recipient list', () => {
  expect([hp('phone'), hp('{{phone}};name'), hp('name,company')]).toEqual([true, true, false]);
  const { detectedCountry, people } = an([{ phone: '+6281234567890' }, { phone: '081398765432' }, { phone: '+6581234567' }], 'hi', 'ID');
  expect(detectedCountry.dial).toBe('62');
  expect(people.map((p) => p.problem)).toEqual(['', '', 'countryMismatch']);
  expect(fv([{ phone: '1' }, { phone: '2' }, { phone: '3' }], () => '+1 more')).toBe('+1, +2, +1 more');
});

import { stripPhoneFromData, serializeVariableTable, parseModalVariableTable } from './batch.js';

test('saved variable data never keeps the phone number', () => {
  const row = { Phone: '0812', phone: '0813', name: 'Sari' };
  expect(stripPhoneFromData(row)).toEqual({ name: 'Sari' });
  expect(row.phone).toBe('0813');
});

test('the draft table follows batch order and column order, and quotes what needs it', () => {
  const items = [
    { batch_pos: 1, variable_columns: ['name', 'company'], variable_data: { company: 'CV "Maju", Tbk', name: 'Budi' } },
    { batch_pos: 0, variable_columns: ['name', 'company'], variable_data: { company: 'Toko\nMaju', name: 'Sari' } },
  ];
  const table = serializeVariableTable(items);
  expect(table).toBe('name,company\nSari,"Toko\nMaju"\nBudi,"CV ""Maju"", Tbk"');
  expect(parseModalVariableTable(table, 2).rows).toEqual([{ name: 'Sari', company: 'Toko\nMaju' }, { name: 'Budi', company: 'CV "Maju", Tbk' }]);
});

test('the draft table adds values the message took from Contacts and keeps empty recipients', () => {
  const items = [
    { batch_pos: 0, template_text: 'Hi {{name}}', variable_columns: ['order-id'.replace('-', '')], variable_data: { 'order-id': 'A1', name: 'Sari' } },
    { batch_pos: 1, template_text: 'Hi {{name}}', variable_columns: ['orderid'], variable_data: { 'order-id': '' } },
  ];
  const table = serializeVariableTable(items);
  expect(table).toBe('orderid,name\nA1,Sari\n"",');
  expect(parseModalVariableTable(table, 2).error).toBeNull();
  expect(serializeVariableTable([{ variable_data: null }])).toBe('');
});

test('the draft table refuses phone columns and the wrong number of rows', () => {
  for (const header of ['phone', 'name,{{phone}}', 'Phone;name']) {
    expect(parseModalVariableTable(`${header}\nx,y`, 1)).toMatchObject({ error: 'drafts.phoneHeaderNotAllowed', rows: [] });
  }
  expect(parseModalVariableTable('', 1).error).toBe('drafts.tableNoHeader');
  expect(parseModalVariableTable(',,\na,b', 1).error).toBe('drafts.tableNoHeader');
  expect(parseModalVariableTable('name', 1)).toMatchObject({ error: 'drafts.tableTooFew', count: 0 });
  expect(parseModalVariableTable('name\nSari\nBudi', 1)).toMatchObject({ error: 'drafts.tableTooMany', count: 2 });
});
