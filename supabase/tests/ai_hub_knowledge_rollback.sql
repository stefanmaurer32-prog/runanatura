-- The checks use synthetic entries and roll back every write.
begin;
do $privileges$
begin
  if not (select relrowsecurity from pg_class where oid='public.runa_ai_hub_knowledge'::regclass)
    or has_table_privilege('authenticated','public.runa_ai_hub_knowledge','SELECT')
    or has_table_privilege('anon','public.runa_ai_hub_knowledge','SELECT')
    or has_table_privilege('authenticated','public.runa_ai_hub_knowledge','INSERT')
    or has_column_privilege('service_role','public.runa_ai_hub_knowledge','workspace','UPDATE') then
    raise exception 'Knowledge permissions are not isolated';
  end if;
end;
$privileges$;

set local role service_role;
do $entries$
declare
  approved uuid;
  affected integer;
begin
  insert into public.runa_ai_hub_knowledge(workspace,title,body,source,category,classification,status,agents) values
    ('runa-natura','Naturretreat','Craniosacralbehandlung am Mittwoch','Testquelle','angebote','confidential','active',array['marketing'])
    returning id into approved;
  insert into public.runa_ai_hub_knowledge(workspace,title,body,category,status,agents) values
    ('runa-natura','Privater Entwurf','Entwurfsnotiz','unternehmen','draft',array['marketing']),
    ('runa-natura','Buchhaltung','Nur Finanzen','preise','active',array['finanzen']),
    ('runa-natura','Archivierter Hinweis','Nur Archiv','prozesse','archived',array['marketing']);
  begin
    insert into public.runa_ai_hub_knowledge(workspace,title,body,category,status)
    values('runa-natura','Niemals freigeben','Test','unternehmen','active');
    raise exception 'An unassigned entry was released';
  exception when check_violation then
    null;
  end;
  if (select count(*) from public.runa_ai_hub_knowledge
       where workspace='runa-natura' and status='active' and agents @> array['marketing']) <> 1 then
    raise exception 'The agent view included drafts, archives or other agents';
  end if;
  if not exists(select 1 from public.runa_ai_hub_knowledge where id=approved
    and classification='confidential' and search_document @@ websearch_to_tsquery('german','Craniosacralbehandlung')) then
    raise exception 'Full-text lookup or confidentiality metadata did not persist';
  end if;

  update public.runa_ai_hub_knowledge set status='archived',revision=2
  where workspace='runa-natura' and id=approved and revision=1;
  get diagnostics affected = row_count;
  if affected<>1 or exists(select 1 from public.runa_ai_hub_knowledge
     where id=approved and status='active' and agents @> array['marketing']) then
    raise exception 'Archiving failed to revoke the agent release';
  end if;
  delete from public.runa_ai_hub_knowledge where id=approved and workspace='runa-natura' and revision=1;
  get diagnostics affected = row_count;
  if affected<>0 then raise exception 'A stale revision could delete a newer entry'; end if;
  delete from public.runa_ai_hub_knowledge where id=approved and workspace='runa-natura' and revision=2;
  get diagnostics affected = row_count;
  if affected<>1 then raise exception 'The current revision could not be deleted'; end if;
end;
$entries$;
reset role;
rollback;
select 'passed' as ai_hub_knowledge_rollback,booking_mode from public.booking_security_settings where id=1;
