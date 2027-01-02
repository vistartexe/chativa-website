-- Run in the admin (platform) Supabase project.
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  supabase_url_enc text, supabase_anon_key_enc text, supabase_service_key_enc text,
  railway_url_enc text, railway_api_key_enc text, cronjob_url_enc text,
  cron_secret_hash text, cron_secret_enc text,
  reveal_count int not null default 0,
  reveal_since timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- No policies: only the server (service role) can read or write.
alter table public.users enable row level security;

create or replace function public.count_reveal_attempt(uid uuid) returns int
language sql security definer set search_path = public as $$
  insert into users as u (id, reveal_count) values (uid, 1)
  on conflict (id) do update set
    reveal_count = case when u.reveal_since < now() - interval '15 minutes' then 1 else u.reveal_count + 1 end,
    reveal_since = case when u.reveal_since < now() - interval '15 minutes' or u.reveal_count = 0 then now() else u.reveal_since end
  returning reveal_count;
$$;
revoke execute on function public.count_reveal_attempt(uuid) from public, anon, authenticated;
grant execute on function public.count_reveal_attempt(uuid) to service_role;
