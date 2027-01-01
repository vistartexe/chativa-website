import { expect, test } from 'vitest';
import { dict, translate } from './i18n';

test('English and Indonesian have the same keys and placeholders', () => {
  expect(Object.keys(dict.id).sort()).toEqual(Object.keys(dict.en).sort());
  const holes = (s) => (s.match(/\{+\w+\}+/g) || []).sort();
  for (const key of Object.keys(dict.en)) expect(holes(dict.id[key]), key).toEqual(holes(dict.en[key]));
});

test('translate fills values and passes unknown text through', () => {
  expect(translate('id', 'compose.option', { n: 2 })).toBe('Opsi 2');
  expect(translate('en', 'about.Compose.rest')).toContain('{{name}}');
  expect(translate('en', 'note.batchSaved', { n: 12 })).toBe('Saved a batch message with 12 drafts.');
  expect(translate('en', 'note.sent', { id: 'A1' })).toBe('#A1 message was sent.');
  expect(translate('id', 'duplicate key value')).toBe('duplicate key value');
  expect(translate('id', 'constructor')).toBe('constructor');
  expect(translate('id', 'Gemini returned error 500. Check the key and model name.')).toContain('galat 500');
});

test('counts of one read as singular', () => {
  expect(translate('en', 'overview.seconds', { n: 1 })).toBe('1 second');
  expect(translate('en', 'training.imported', { n: 2 })).toBe('Imported 2 messages.');
});
