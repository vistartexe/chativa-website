import { mask } from './wa';

async function embed(texts) {
  const model = 'models/gemini-embedding-2';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ requests: texts.map((text) => ({ model, content: { parts: [{ text }] }, outputDimensionality: 768 })) }),
    });
    if (!r.ok) { console.warn(`Embedding failed with status ${r.status}`); return null; }
    return (await r.json()).embeddings.map((e) => JSON.stringify(e.values));
  } catch { return null; }
}

// Returns [] on any problem, so writing falls back to recent messages.
export async function similar(sb, { query, phone, profile }) {
  const scope = [phone && `phone_e164.eq.${phone}`, profile && `style_profile_id.eq.${profile}`].filter(Boolean).join(',');
  if (!scope || !process.env.GEMINI_API_KEY) return [];
  // Index up to 20 new or edited messages each time.
  const { data: todo, error } = await sb.from('messages').select('id, prompt_input, incoming_context, final_text, imported')
    .or(scope).is('embedding', null).eq('use_for_training', true).in('status', ['ready', 'sent', 'archived']).limit(20);
  if (error) return [];
  const vectors = await embed([query, ...todo.map((m) => mask(m.imported ? m.final_text : [m.prompt_input, m.incoming_context, m.final_text].filter(Boolean).join('\n')))]);
  if (!vectors) return [];
  await Promise.all(todo.map((m, i) => sb.from('messages').update({ embedding: vectors[i + 1] }).eq('id', m.id)));
  const { data } = await sb.rpc('match_messages', { query: vectors[0], contact: phone || null, profile: profile || null });
  return data || [];
}
