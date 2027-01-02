import { createClient } from '@supabase/supabase-js';
import { admin } from './supabase-admin';
import { decrypt } from './crypto';
import { safeUrl } from './url-safety';
import { currentUser } from './integrations';
import { scopedFetch } from './scoped-fetch';

// Read fresh each time, so a change in Settings applies at once. URLs are re-checked before use.
export async function userConfig(userId) {
  const { data } = await admin().from('users').select('*').eq('id', userId).maybeSingle();
  const read = (f) => { try { return data?.[`${f}_enc`] ? decrypt(data[`${f}_enc`], `${userId}:${f}`) : ''; } catch { return ''; } };
  const url = async (f) => { const v = read(f); return v ? await safeUrl(v) : null; };
  return { supabaseUrl: await url('supabase_url'), serviceKey: read('supabase_service_key'),
    gateway: { url: await url('railway_url'), apiKey: read('railway_api_key') } };
}
// A client for that user's own project, carrying their gateway. null until Supabase is connected.
export async function userDb(userId) {
  const c = await userConfig(userId);
  if (!c.supabaseUrl || !c.serviceKey) return null;
  const db = createClient(c.supabaseUrl, c.serviceKey, { auth: { persistSession: false }, global: { fetch: scopedFetch(userId) } });
  db.gateway = c.gateway;
  return db;
}
export async function userSession() {
  const user = await currentUser();
  return user && userDb(user.id);
}
