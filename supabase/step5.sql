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
create function match_messages(query extensions.vector(768), contact text, profile uuid)
returns table (id uuid, final_text text) language sql stable set search_path = public, extensions as $$
  select m.id, m.final_text from messages m
  where m.user_id = auth.uid() and m.embedding is not null and m.use_for_training
    and m.status in ('ready', 'sent', 'archived') and (m.phone_e164 = contact or m.style_profile_id = profile)
  order by (m.embedding <=> query) - case when m.phone_e164 = contact then 0.1 else 0 end
  limit 5
$$;
commit;
