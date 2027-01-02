import { PostgrestClient } from '@supabase/postgrest-js';
import { createBrowserClient } from '@supabase/ssr';
// Sign-in uses the admin project. Data goes through our server to the user's own project.
export const db = () => ({
  auth: createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).auth,
  from: (table) => new PostgrestClient(`${location.origin}/api/data/rest/v1`).from(table),
});
