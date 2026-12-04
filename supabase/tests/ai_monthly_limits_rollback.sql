-- Test data, temporary configuration and usage rows are discarded at rollback.
begin;
do $fixtures$
declare
  workspace text := 'quota-test-'||gen_random_uuid();
  provider_a uuid := gen_random_uuid();
  provider_b uuid := gen_random_uuid();
  provider_closed uuid := gen_random_uuid();
  provider_paid uuid := gen_random_uuid();
begin
  perform set_config('runa.quota_workspace',workspace,true);
  perform set_config('runa.quota_a',provider_a::text,true);
  perform set_config('runa.quota_b',provider_b::text,true);
  perform set_config('runa.quota_closed',provider_closed::text,true);
  perform set_config('runa.quota_paid',provider_paid::text,true);
  insert into public.runa_ai_hub(workspace,revision,config) values (
    workspace,4,jsonb_build_object(
      'providers',jsonb_build_array(
        jsonb_build_object('id',provider_a,'kind','local','enabled',true,'monthlyCalls',2),
        jsonb_build_object('id',provider_b,'kind','openrouter','enabled',true),
        jsonb_build_object('id',provider_closed,'kind','local','enabled',true,'monthlyCalls',0),
        jsonb_build_object('id',provider_paid,'kind','compatible','enabled',true)
      ),
      'agents','{"analyse":{"enabled":true,"monthlyCalls":1},"qualitaet":{"enabled":true,"monthlyCalls":0},"seo":{"enabled":false}}'::jsonb,
      'changes','[]'::jsonb
    )
  );
  insert into runa_ai_quota_internal.monthly_usage(workspace,month_start,scope,key,used) values
    (workspace,(runa_ai_quota_internal.current_month()-interval '1 month')::date,'provider',provider_a::text,500),
    (workspace,(runa_ai_quota_internal.current_month()-interval '1 month')::date,'agent','analyse',500);
end;
$fixtures$;

set local role service_role;
do $quota$
declare
  ws text := current_setting('runa.quota_workspace');
  a uuid := current_setting('runa.quota_a')::uuid;
  b uuid := current_setting('runa.quota_b')::uuid;
begin
  if has_function_privilege('authenticated','public.runa_ai_reserve_model_call(text,integer,uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.runa_ai_monthly_usage(text)','EXECUTE')
    or has_function_privilege('authenticated','public.runa_ai_monthly_usage(text)','EXECUTE')
    or has_table_privilege('authenticated','runa_ai_quota_internal.monthly_usage','SELECT')
    or has_table_privilege('service_role','runa_ai_quota_internal.monthly_usage','INSERT') then
    raise exception 'Usage data or reservation exposed directly';
  end if;
  if exists(select 1 from public.runa_ai_monthly_usage(ws)) then raise exception 'Previous month leaked'; end if;
  if public.runa_ai_reserve_model_call(ws,3,a,null) is distinct from 'changed'
    or public.runa_ai_reserve_model_call(ws,4,a,'seo') is distinct from 'changed'
    or public.runa_ai_reserve_model_call(ws,4,current_setting('runa.quota_paid')::uuid,null) is distinct from 'changed'
    or public.runa_ai_reserve_model_call(ws,4,current_setting('runa.quota_closed')::uuid,null) is distinct from 'provider_limit'
    or public.runa_ai_reserve_model_call(ws,4,a,'qualitaet') is distinct from 'agent_limit' then
    raise exception 'Stale, disabled or zero-limit settings were ignored';
  end if;
  if exists(select 1 from public.runa_ai_monthly_usage(ws)) then raise exception 'Blocked request consumed an attempt'; end if;

  if public.runa_ai_reserve_model_call(ws,4,a,'analyse') is distinct from 'reserved'
    or public.runa_ai_reserve_model_call(ws,4,b,'analyse') is distinct from 'agent_limit'
    or public.runa_ai_reserve_model_call(ws,4,a,'analyse') is distinct from 'agent_limit'
    or public.runa_ai_reserve_model_call(ws,4,a,null) is distinct from 'reserved'
    or public.runa_ai_reserve_model_call(ws,4,a,null) is distinct from 'provider_limit'
    or public.runa_ai_reserve_model_call(ws,4,b,null) is distinct from 'reserved' then
    raise exception 'Quota was exceeded or a free slot was lost';
  end if;
  if (select used from public.runa_ai_monthly_usage(ws) where scope='provider' and key=a::text) is distinct from 2::bigint
    or (select used from public.runa_ai_monthly_usage(ws) where scope='provider' and key=b::text) is distinct from 1::bigint
    or (select used from public.runa_ai_monthly_usage(ws) where scope='agent' and key='analyse') is distinct from 1::bigint
    or (select count(*) from public.runa_ai_monthly_usage(ws))<>3 then
    raise exception 'Usage was counted incorrectly';
  end if;
  if exists(select 1 from public.runa_ai_monthly_usage('runa-natura') where key in (a::text,b::text)) then
    raise exception 'A different workspace received usage';
  end if;
end;
$quota$;
reset role;

-- Check that a completed proposal survives when the reviewer reaches a limit.
do $review_fixture$
declare
  actor uuid;
  job uuid;
  hub int;
begin
  select r.user_id into strict actor from public.user_roles r join auth.users u on u.id=r.user_id
  where r.role in ('admin','superadmin') and u.email_confirmed_at is not null and not u.is_anonymous limit 1;
  update public.runa_ai_hub
  set config=jsonb_set(config,'{agents}','{"analyse":{"enabled":true},"qualitaet":{"enabled":true}}'),revision=revision+1
  where workspace='runa-natura' returning revision into hub;
  insert into public.runa_ai_tasks(workspace,title,status,revision,agent_id)
  values('runa-natura','Kontingenttest','in_progress',1,'analyse') returning id into job;
  perform set_config('runa.quota_actor',actor::text,true);
  perform set_config('runa.quota_job',job::text,true);
  perform set_config('runa.quota_hub_revision',hub::text,true);
end;
$review_fixture$;

set local role service_role;
do $review_limit$
declare
  actor uuid := current_setting('runa.quota_actor')::uuid;
  job uuid := current_setting('runa.quota_job')::uuid;
  hub int := current_setting('runa.quota_hub_revision')::int;
  first_run jsonb := public.runa_ai_start_task_review(actor,job,1,hub,'qualitaet');
  second_run jsonb;
begin
  if public.runa_ai_finish_task_review(actor,(first_run->>'id')::uuid,'review_limit','Vorschlag aus Test',null)
    is distinct from 'review_limit' then raise exception 'Reviewer limit could not close the run'; end if;
  second_run := public.runa_ai_start_task_review(actor,job,1,hub,'qualitaet');
  if public.runa_ai_finish_task_review(actor,(second_run->>'id')::uuid,'draft_limit',null,null)
    is distinct from 'draft_limit' then raise exception 'Author limit could not close the run'; end if;
end;
$review_limit$;
reset role;

do $review_result$
begin
  if not exists(select 1 from public.runa_ai_task_reviews where task_id=current_setting('runa.quota_job')::uuid
    and status='failed' and failure='review_limit' and proposal='Vorschlag aus Test' and review is null) then
    raise exception 'Reviewer limit discarded the successful proposal';
  end if;
end;
$review_result$;
rollback;
select 'passed' as ai_monthly_limits_rollback,booking_mode from public.booking_security_settings where id=1;
