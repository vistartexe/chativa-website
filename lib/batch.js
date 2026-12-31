import { normalize } from './wa.js';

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

export function parseCsv(text) {
  const first = text.split('\n')[0];
  const sep = first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim()));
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
