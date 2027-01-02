-- Run once in your own, empty Supabase project.
create table messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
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

begin;
create table contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  display_name text,
  phone_e164 text not null,
  tags text[] not null default '{}',
  notes text,
  unique (user_id, phone_e164)
);
create table user_settings (
  user_id uuid primary key,
  country text not null default 'ID',
  language text not null default 'Indonesian',
  tone text not null default 'Friendly',
  length text not null default 'Short',
  emoji text not null default 'A few'
);
alter table contacts enable row level security;
alter table user_settings enable row level security;
alter table messages
  add column contact_id uuid references contacts on delete set null,
  add column updated_at timestamptz not null default now(),
  add column opened_at timestamptz,
  add column sent_at timestamptz,
  add column compose_duration_ms int,
  add column remind_at timestamptz;
create function stamp_message() returns trigger language plpgsql as $$
begin
  new.contact_id := (select id from contacts where user_id = new.user_id and phone_e164 = new.phone_e164);
  new.updated_at := now();
  if new.status = 'opened' then new.opened_at := coalesce(new.opened_at, now()); end if;
  if new.status = 'sent' then new.sent_at := coalesce(new.sent_at, now()); end if;
  return new;
end $$;
create trigger stamp before insert or update on messages for each row execute function stamp_message();
create function link_contact() returns trigger language plpgsql as $$
begin
  update messages set updated_at = now() where user_id = new.user_id and (contact_id = new.id or phone_e164 = new.phone_e164);
  return new;
end $$;
create trigger link after insert or update on contacts for each row execute function link_contact();
update messages set updated_at = created_at;
commit;

begin;
create table style_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  default_tone text not null default 'Friendly',
  rules text not null default '',
  unique (user_id, name)
);
alter table style_profiles enable row level security;
alter table messages add column style_profile_id uuid references style_profiles on delete set null;
commit;

alter table messages add column imported boolean not null default false;

begin;
create extension if not exists vector with schema extensions;
alter table messages add column embedding extensions.vector(768);
-- Edited text needs a new embedding.
create function unembed() returns trigger language plpgsql as $$
begin
  if new.final_text is distinct from old.final_text then new.embedding := null; end if;
  return new;
end $$;
create trigger unembed before update on messages for each row execute function unembed();
create function match_messages(query extensions.vector(768), contact text, profile uuid, owner uuid)
returns table (id uuid, final_text text) language sql stable set search_path = public, extensions as $$
  select m.id, m.final_text from messages m
  where m.user_id = owner and m.embedding is not null and m.use_for_training
    and m.status in ('ready', 'sent', 'archived') and (m.phone_e164 = contact or m.style_profile_id = profile)
  order by (m.embedding <=> query) - case when m.phone_e164 = contact then 0.1 else 0 end
  limit 5
$$;
commit;

begin;
alter table messages add column scheduled_at timestamptz, add column wa_message_id text, add column send_error text;
alter table messages drop constraint messages_status_check;
alter table messages add constraint messages_status_check check (status in ('draft','ready','scheduled','opened','sent','failed','archived'));
create index messages_scheduled_due_idx on messages (scheduled_at) where status = 'scheduled';
commit;

alter table messages drop constraint if exists messages_status_check;
update messages set sent_at = coalesce(sent_at, updated_at), status = 'sent' where status in ('opened','archived');
update messages set status = 'draft' where status in ('ready','failed');
alter table messages add constraint messages_status_check check (status in ('draft','scheduled','sent'));
create or replace function match_messages(query extensions.vector(768), contact text, profile uuid, owner uuid)
returns table (id uuid, final_text text) language sql stable set search_path = public, extensions as $$
  select m.id, m.final_text from messages m
  where m.user_id = owner and m.embedding is not null and m.use_for_training
    and m.status in ('sent') and (m.phone_e164 = contact or m.style_profile_id = profile)
  order by (m.embedding <=> query) - case when m.phone_e164 = contact then 0.1 else 0 end
  limit 5
$$;

-- batch_id groups the drafts of one multi-recipient save; batch_pos keeps the recipients in the order entered.
begin;
alter table messages add column if not exists batch_id uuid;
alter table messages add column if not exists batch_pos int;
create index if not exists messages_user_batch_idx
  on messages (user_id, batch_id)
  where batch_id is not null;
commit;

begin;
alter table messages drop constraint if exists messages_status_check;
alter table messages add constraint messages_status_check
  check (status in ('draft','scheduled','sent','failed','unscheduled','imported'));
alter table messages add column if not exists sent_at timestamptz;
-- When the app itself last sent the message. Unlike sent_at, "Mark as draft" does not clear it.
alter table messages add column if not exists dispatched_at timestamptz;
create index if not exists idx_messages_user_scheduled
  on messages (user_id, scheduled_at) where status = 'scheduled';
create index if not exists idx_messages_user_sent_at
  on messages (user_id, sent_at desc) where status = 'sent';
commit;

-- Keeps the {{variable}} template and each recipient's values, so a draft's variable table can be edited later.
begin;
alter table messages add column if not exists template_text text;
alter table messages add column if not exists variable_columns text[];
alter table messages add column if not exists variable_data jsonb;
commit;
