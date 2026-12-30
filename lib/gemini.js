import { cookies } from 'next/headers';
import { server } from './server';
export const fail = (error, status) => Response.json({ error }, { status });
export async function session() {
  const jar = await cookies();
  const sb = server(() => jar.getAll());
  const { data: { user } } = await sb.auth.getUser();
  return user && sb;
}
export const keepVariables = (names) => names.length
  ? ` Every one of the 3 options must contain these placeholders exactly as written: ${names.map((n) => `{{${n}}}`).join(', ')}. Never replace them with values and never invent other placeholders.`
  : '';
export async function gemini(system, input) {
  if (!process.env.GEMINI_API_KEY) return { error: fail('Server setup: add GEMINI_API_KEY to .env.local, then restart.', 500) };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  if (r.status === 429) return { error: fail('Free limit reached. Wait a little, then try again.', 429) };
  if (!r.ok) return { error: fail(`Gemini returned error ${r.status}. Check the key and model name.`, 502) };
  try {
    const out = JSON.parse((await r.json()).candidates[0].content.parts[0].text);
    return { list: out.filter((s) => typeof s === 'string') };
  } catch { return { error: fail('The AI reply was unreadable. Try again.', 502) }; }
}
