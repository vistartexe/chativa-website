alter table messages drop constraint if exists messages_status_check;
update messages set sent_at = coalesce(sent_at, updated_at), status = 'sent' where status in ('opened','archived');
update messages set status = 'draft' where status in ('ready','failed');
alter table messages add constraint messages_status_check check (status in ('draft','scheduled','sent'));
create or replace function match_messages(query extensions.vector(768), contact text, profile uuid)
returns table (id uuid, final_text text) language sql stable set search_path = public, extensions as $$
  select m.id, m.final_text from messages m
  where m.user_id = auth.uid() and m.embedding is not null and m.use_for_training
    and m.status in ('sent') and (m.phone_e164 = contact or m.style_profile_id = profile)
  order by (m.embedding <=> query) - case when m.phone_e164 = contact then 0.1 else 0 end
  limit 5
$$;
