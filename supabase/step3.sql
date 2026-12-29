begin;
create table style_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  default_tone text not null default 'Friendly',
  rules text not null default '',
  unique (user_id, name)
);
alter table style_profiles enable row level security;
create policy own_rows on style_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table messages add column style_profile_id uuid references style_profiles on delete set null;
commit;
