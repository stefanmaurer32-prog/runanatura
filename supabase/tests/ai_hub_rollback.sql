-- The checks use synthetic data and roll back every write.
begin;
do $privileges$
begin
  if not (select relrowsecurity from pg_class where oid='public.runa_ai_hub'::regclass)
    or not (select relrowsecurity from pg_class where oid='public.runa_ai_hub_runs'::regclass)
    or has_table_privilege('authenticated','public.runa_ai_hub','SELECT')
    or has_column_privilege('authenticated','public.runa_ai_hub','config','UPDATE')
    or has_table_privilege('authenticated','public.runa_ai_hub_runs','SELECT')
    or has_table_privilege('anon','public.runa_ai_hub','SELECT')
    or has_table_privilege('anon','public.runa_ai_hub_runs','INSERT') then
    raise exception 'Public or member roles can access private hub data';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public'
    and table_name='runa_ai_hub_runs' and column_name in ('prompt','reply','answer','secret')) then
    raise exception 'Run logs contain private message columns';
  end if;
end;
$privileges$;

set local role service_role;
do $workspace$
declare
  baseline integer;
  affected integer;
begin
  select revision into strict baseline from public.runa_ai_hub where workspace='runa-natura';
  update public.runa_ai_hub set config=jsonb_set(config,'{changes}',
    '[{"label":"Test im Rollback","at":"2026-12-04T10:00:00Z"}]'::jsonb),
    revision=baseline+1 where workspace='runa-natura' and revision=baseline;
  get diagnostics affected = row_count;
  if affected<>1 then raise exception 'The current revision could not be updated'; end if;

  update public.runa_ai_hub set revision=baseline+1 where workspace='runa-natura' and revision=baseline;
  get diagnostics affected = row_count;
  if affected<>0 then raise exception 'A stale revision could overwrite current settings'; end if;

  insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success)
  values('runa-natura',gen_random_uuid(),'Testanbieter','testmodell',12,true);
  if not exists (select 1 from public.runa_ai_hub_runs where workspace='runa-natura' and provider='Testanbieter') then
    raise exception 'The model run could not be recorded';
  end if;
end;
$workspace$;
reset role;

rollback;
select 'passed' as ai_hub_rollback,booking_mode from public.booking_security_settings where id=1;
