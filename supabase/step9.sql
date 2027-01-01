-- Run this BEFORE deploying the new app code. Safe to run more than once.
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
