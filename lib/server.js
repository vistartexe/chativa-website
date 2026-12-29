import { createServerClient } from '@supabase/ssr';
export const server = (getAll, setAll = () => {}) => createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll, setAll } });
