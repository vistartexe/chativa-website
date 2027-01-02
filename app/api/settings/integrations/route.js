import { admin } from '../../../../lib/supabase-admin';
import { encrypt } from '../../../../lib/crypto';
import { safeUrl } from '../../../../lib/url-safety';
import { fields, urlFields, reply, currentUser } from '../../../../lib/integrations';

// Says only which fields are set. Values leave the server through /reveal alone.
export async function GET() {
  const user = await currentUser();
  if (!user) return reply({ error: 'integrations.signIn' }, 401);
  const { data, error } = await admin().from('users').select('*').eq('id', user.id).maybeSingle();
  if (error) return reply({ error: 'integrations.unavailable' }, 503);
  return reply({ configured: Object.fromEntries(fields.map((f) => [f, Boolean(data?.[`${f}_enc`])])) });
}

export async function PUT(req) {
  const user = await currentUser();
  if (!user) return reply({ error: 'integrations.signIn' }, 401);
  const { changes } = await req.json().catch(() => ({}));
  const row = { id: user.id, email: user.email, updated_at: new Date().toISOString() };
  try {
    for (const [field, raw] of Object.entries(changes || {})) {
      if (!fields.includes(field) || typeof raw !== 'string' || raw.length > 4096) return reply({ error: 'integrations.failed' }, 400);
      let value = raw.trim();
      if (value && urlFields.includes(field)) value = await safeUrl(value);
      if (value === null) return reply({ error: 'integrations.badUrl', field }, 400);
      row[`${field}_enc`] = value ? encrypt(value, `${user.id}:${field}`) : null;
    }
  } catch { return reply({ error: 'integrations.unavailable' }, 503); }
  const { error } = await admin().from('users').upsert(row);
  return error ? reply({ error: 'integrations.unavailable' }, 503) : reply({ ok: true });
}
