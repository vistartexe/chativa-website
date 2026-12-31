-- Run this BEFORE deploying the new app code: the dashboard reads both columns.
-- batch_id groups the drafts of one multi-recipient save; batch_pos keeps the recipients in the order entered.
begin;
alter table messages add column if not exists batch_id uuid;
alter table messages add column if not exists batch_pos int;
create index if not exists messages_user_batch_idx
  on messages (user_id, batch_id)
  where batch_id is not null;
commit;
