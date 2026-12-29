create table messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  phone_e164 text not null,
  prompt_input text not null,
  incoming_context text,
  generated_text text not null,
  final_text text not null,
  status text not null default 'draft' check (status in ('draft','ready','opened','sent','archived')),
  use_for_training boolean not null default true,
  created_at timestamptz not null default now()
);
create index on messages (user_id, phone_e164, created_at desc);
alter table messages enable row level security;
create policy own_rows on messages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
