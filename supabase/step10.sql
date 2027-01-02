-- Run BEFORE deploying the new app code. Safe to run more than once.
-- Keeps the {{variable}} template and each recipient's values, so a draft's variable table can be edited later.
begin;
alter table messages add column if not exists template_text text;
alter table messages add column if not exists variable_columns text[];
alter table messages add column if not exists variable_data jsonb;
commit;
