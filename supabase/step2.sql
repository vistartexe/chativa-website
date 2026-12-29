begin;
create table contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  display_name text,
  phone_e164 text not null,
  tags text[] not null default '{}',
  notes text,
  unique (user_id, phone_e164)
);
create table user_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  country text not null default 'ID',
  language text not null default 'Indonesian',
  tone text not null default 'Friendly',
  length text not null default 'Short',
  emoji text not null default 'A few'
);
alter table contacts enable row level security;
alter table user_settings enable row level security;
create policy own_rows on contacts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on user_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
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
