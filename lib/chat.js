import { mask } from './wa.js';
// Matches Android "31/12/26, 23.59 - " and iOS "[31/12/26, 23.59.01] " line starts.
const head = /^\[?\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},? \d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?[ap]\.?m\.?)?(?:\]| -) (.*)$/i;
const skip = /^(<.+>|(image|video|audio|sticker|gif|document) omitted|(this message was|you) deleted.*|pesan ini (telah )?dihapus.*)$/i;

export function parseChat(raw) {
  const out = [];
  let current = null;
  for (const line of raw.replace(/[\u200e\u200f\r]/g, '').split('\n')) {
    const start = line.match(head);
    if (start) {
      const said = start[1].match(/^([^:]{1,60}): (.*)$/);
      current = said ? { sender: said[1], text: said[2] } : null;
      if (current) out.push(current);
    } else if (current) current.text += `\n${line}`;
  }
  return out.map((m) => ({ ...m, text: m.text.replace('<This message was edited>', '').trim() }))
    .filter((m) => m.text && !skip.test(m.text));
}

export function anonymize(text, names) {
  const words = names.flatMap((n) => [n, ...n.split(/\s+/)]).map((w) => w.trim()).filter((w) => w.length >= 3)
    .sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const hidden = words.length ? text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu'), '[name]') : text;
  return mask(hidden);
}

// A sample chat export for the Training Data page. parseChat() must be able to read it.
export function buildTrainingTemplate(lang = 'en') {
  const lines = lang === 'id' ? [
    '31/12/26, 09.15 - Pelanggan: Halo kak, pesanan saya sudah dikirim belum ya?',
    '31/12/26, 09.17 - Saya: Halo Kak! Sudah kami kirim pagi ini lewat JNE ya. Ini nomor resinya: 1234567890.',
    '31/12/26, 09.20 - Pelanggan: Oke terima kasih banyak kak!',
    '31/12/26, 09.21 - Saya: Sama-sama Kak, semoga barangnya cepat sampai dan sesuai harapan!',
  ] : [
    '31/12/26, 09.15 - Customer: Hi, has my order been shipped yet?',
    '31/12/26, 09.17 - Me: Hi! Yes, we shipped it this morning via express courier. Here is your tracking number: 1234567890.',
    '31/12/26, 09.20 - Customer: Great, thank you so much!',
    '31/12/26, 09.21 - Me: You are welcome! Let me know once it arrives safely.',
  ];
  return `${lines.join('\n')}\n`;
}
