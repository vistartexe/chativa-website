begin;
alter table messages add column scheduled_at timestamptz, add column wa_message_id text, add column send_error text;
alter table messages drop constraint messages_status_check;
alter table messages add constraint messages_status_check check (status in ('draft','ready','scheduled','opened','sent','failed','archived'));
create index messages_scheduled_due_idx on messages (scheduled_at) where status = 'scheduled';
commit;
