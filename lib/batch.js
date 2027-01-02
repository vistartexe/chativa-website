import { normalize, parseExplicitCountryPhone } from './wa.js';

export const MAX_ROWS = 100;
const samplePhones = { ID: '0812-3456-7890', MY: '012-345-6789', SG: '8123-4567', AU: '0412-345-678', IN: '98765-43210', GB: '07400-123456', US: '201-555-0123' };
const sampleValues = { name: 'Sari', company: 'Toko Maju' };

// "name, {{company}}" -> ['name', 'company']. "phone" is always a column, so it is not a variable.
export function parseVariableList(raw = '') {
  const seen = new Map();
  for (const [, braced, plain] of raw.matchAll(/\{\{([^{}]*)\}\}|([^,;{}\n]+)/g)) {
    const name = (braced ?? plain).trim().replace(/\s+/g, '_').replace(/\W/g, '');
    const key = name.toLowerCase();
    if (name && key !== 'phone' && !seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()];
}

// Variable names from the first row of a typed or uploaded table.
export const headerVariables = (table = '') => parseVariableList(table.trim().split('\n')[0]);

export const placeholders = (text) => [...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1].toLowerCase()))];

export function buildCsvTemplate(variables = [], countryCode = 'ID') {
  const names = variables.length ? variables : ['name', 'company'];
  const values = names.map((n) => sampleValues[n.toLowerCase()] || `Sample ${n}`);
  return `${['phone', ...names].join(',')}\n${[samplePhones[countryCode] || samplePhones.ID, ...values].join(',')}\n`;
}

// One entry per CSV row, with the message filled in and the reason a row is skipped.
export function recipients(rows, message, country, names = {}) {
  const seen = new Set();
  return rows.slice(0, MAX_ROWS).map((row, i) => {
    const phone = normalize(row.phone || '', country);
    const data = { ...row, name: row.name || names[phone] };
    const { text, missing } = fill(message, data);
    const problem = !phone ? 'badPhone' : seen.has(phone) ? 'duplicate' : missing.length ? 'missing' : '';
    if (phone) seen.add(phone);
    return { line: i + 2, phone, data, text, missing, problem };
  });
}

// keepQuoted keeps a row that is only "", which is how a recipient with no values is written.
export function parseCsv(text, { keepQuoted = false } = {}) {
  if (typeof text !== 'string') return [];
  const first = text.split('\n')[0];
  const sep = first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = [[]];
  const withQuotes = new Set();
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) { quoted = true; withQuotes.add(rows.at(-1)); }
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim()) || (keepQuoted && withQuotes.has(r)));
  if (!header) return [];
  const keys = header.map((h) => h.replace('\uFEFF', '').trim().replace(/^\{\{\s*|\s*\}\}$/g, '').replace(/\s+/g, '_').toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

export function fill(template, row) {
  const missing = [];
  const text = template.replace(/\{\{\s*(\w+)\s*\}\}/g, (tag, key) => {
    const value = row[key.toLowerCase()];
    if (!value) missing.push(key);
    return value || tag;
  });
  return { text, missing };
}

export function hasPhoneHeader(text = '') {
  const line = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).find((l) => l.trim()) || '';
  // A dummy data row lets parseCsv read the header with its own rules.
  const sep = line.split(';').length > line.split(',').length ? ';' : ',';
  return !!line && 'phone' in (parseCsv(`${line}\nx${sep}`)[0] || {});
}

// Like recipients(), but the first number with a calling code fixes the country for the whole table.
export function analyzeTableRecipients(rows, message, fallback, names = {}) {
  let detected = null;
  for (const row of rows.slice(0, MAX_ROWS)) if ((detected = parseExplicitCountryPhone(row.phone, fallback))) break;
  const people = recipients(rows, message, detected?.country || fallback, names).map((p, i) => {
    if (!detected) return p;
    const own = parseExplicitCountryPhone(rows[i].phone, detected.country);
    const wrong = !p.phone || !p.phone.startsWith(detected.dial) || (own && own.dial !== detected.dial);
    return wrong ? { ...p, problem: 'countryMismatch', dial: `+${detected.dial}` } : p;
  });
  return { detectedCountry: detected && { country: detected.country, dial: detected.dial }, people };
}

export function formatValidRecipients(list, t) {
  if (!list.length) return '0';
  const shown = list.slice(0, 2).map((p) => `+${p.phone}`);
  if (list.length > 2) shown.push(t('drafts.moreRecipients', { n: list.length - 2 }));
  return shown.join(', ');
}

// The table columns kept on a saved draft: everything except the phone number.
export const stripPhoneFromData = (row) => Object.fromEntries(Object.entries(row || {}).filter(([key]) => key.toLowerCase() !== 'phone'));

// A column name loses characters such as "-" that a data key keeps.
const dataKey = (data, column) => Object.keys(data).find((k) => k.replace(/\W/g, '').toLowerCase() === column.toLowerCase());
const csvCell = (value) => /[",;\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

// Rebuilds the variable table of a saved draft or batch, one row per recipient, never with phone numbers.
export function serializeVariableTable(items) {
  const ordered = [...items].sort((a, b) => (a.batch_pos ?? 0) - (b.batch_pos ?? 0));
  const columns = new Map();
  const add = (name) => { const key = name.toLowerCase(); if (key !== 'phone' && !columns.has(key)) columns.set(key, name); };
  // The database does not keep the order of variable_data, so the saved column list gives it.
  ordered.forEach((x) => x.variable_columns?.forEach(add));
  // A value the message used without a column of its own, such as a name taken from Contacts.
  for (const x of ordered) {
    const used = placeholders(x.template_text || '');
    for (const [key, value] of Object.entries(x.variable_data || {})) {
      if (value && used.includes(key) && ![...columns.keys()].some((c) => dataKey({ [key]: value }, c))) add(key);
    }
  }
  if (!columns.size) return '';
  const lines = ordered.map((x) => {
    const data = x.variable_data || {};
    const cells = [...columns.values()].map((c) => csvCell(String(data[dataKey(data, c)] ?? '')));
    // An all-empty row would be read as a blank line, so mark it.
    return cells.every((c) => !c) ? ['""', ...cells.slice(1)].join(',') : cells.join(',');
  });
  return [[...columns.values()].map(csvCell).join(','), ...lines].join('\n');
}

// Reads the table typed in the draft pop-up. It needs exactly one row per recipient and no phone column.
export function parseModalVariableTable(raw, expectedRows) {
  const fail = (error, count) => ({ error, count, rows: [] });
  if (hasPhoneHeader(raw)) return fail('drafts.phoneHeaderNotAllowed');
  const header = String(raw ?? '').split('\n').find((line) => line.trim());
  if (!header || !headerVariables(header).length) return fail('drafts.tableNoHeader');
  const rows = parseCsv(raw, { keepQuoted: true });
  if (rows.length < expectedRows) return fail('drafts.tableTooFew', rows.length);
  if (rows.length > expectedRows) return fail('drafts.tableTooMany', rows.length);
  return { error: null, count: rows.length, rows };
}
