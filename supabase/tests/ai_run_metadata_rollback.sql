-- Test workspace and its protocol rows are discarded at rollback.
begin;
select set_config('runa.runlog_workspace','runlog-test-'||gen_random_uuid(),true);
insert into public.runa_ai_hub(workspace) values(current_setting('runa.runlog_workspace'));

set local role service_role;
do $checks$
declare
  ws text := current_setting('runa.runlog_workspace');
  provider_local uuid := gen_random_uuid();
  provider_remote uuid := gen_random_uuid();
  comparison uuid := gen_random_uuid();
  review uuid := gen_random_uuid();
begin
  if has_table_privilege('authenticated','public.runa_ai_hub_runs','SELECT')
    or has_table_privilege('authenticated','public.runa_ai_hub_runs','INSERT')
    or has_table_privilege('anon','public.runa_ai_hub_runs','SELECT') then
    raise exception 'The browser has direct access to technical logs';
  end if;

  insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success)
  values(ws,provider_local,'Legacy provider','legacy-model',20,true);
  insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,cost_usd,success,
    operation,agent_id,data_level,provider_kind,external_approved,group_id,attempt)
  values
    (ws,provider_local,'Local provider','local-model',15,null,false,'comparison',null,'internal','local',false,comparison,1),
    (ws,provider_remote,'External provider','fixture/model:free',60,0,true,'comparison',null,'internal','openrouter',true,comparison,2),
    (ws,provider_local,'Local provider','local-model',19,null,true,'task_draft','analyse','confidential','local',false,review,1),
    (ws,provider_local,'Local provider','local-model',22,null,true,'task_review','qualitaet','confidential','local',false,review,2);

  begin
    insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success,
      operation,data_level,provider_kind,external_approved,group_id,attempt)
    values(ws,provider_remote,'External provider','fixture/model:free',32,true,'routing','public','openrouter',false,gen_random_uuid(),1);
    raise exception 'An external run without approval was recorded as valid';
  exception when check_violation then null;
  end;
  begin
    insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success,
      operation,data_level,provider_kind,external_approved,group_id,attempt)
    values(ws,provider_remote,'External provider','fixture/model:free',32,true,'routing','confidential','openrouter',true,gen_random_uuid(),1);
    raise exception 'An external run accepted a confidential classification';
  exception when check_violation then null;
  end;
  begin
    insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success,operation)
    values(ws,provider_local,'Local provider','local-model',32,true,'routing');
    raise exception 'Incomplete run metadata was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success,
      operation,data_level,provider_kind,external_approved,group_id,attempt)
    values(ws,provider_local,'Local provider','local-model',32,true,'comparison','internal','local',false,comparison,2);
    raise exception 'The same attempt was recorded twice';
  exception when unique_violation then null;
  end;

  if not exists(select 1 from public.runa_ai_hub_runs where workspace=ws and model='legacy-model'
      and operation is null and external_approved is null)
    or not exists(select 1 from public.runa_ai_hub_runs where workspace=ws and group_id=comparison
      and attempt=2 and external_approved and cost_usd=0 and success)
    or not exists(select 1 from public.runa_ai_hub_runs where workspace=ws and group_id=comparison
      and attempt=1 and cost_usd is null and not success)
    or not exists(select 1 from public.runa_ai_hub_runs where workspace=ws and group_id=review
      and operation='task_review' and agent_id='qualitaet' and data_level='confidential')
    or (select count(*) from public.runa_ai_hub_runs where workspace=ws)<>5 then
    raise exception 'Existing entries or new grouping metadata were lost';
  end if;
end;
$checks$;
reset role;

rollback;
select 'passed' as ai_run_metadata_rollback,booking_mode from public.booking_security_settings where id=1;
