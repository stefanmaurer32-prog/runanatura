create schema runa_ai_quota_internal;
revoke all on schema runa_ai_quota_internal from public,anon,authenticated,service_role;
grant usage on schema runa_ai_quota_internal to service_role;

create table runa_ai_quota_internal.monthly_usage (
  workspace text not null references public.runa_ai_hub(workspace) on delete cascade,
  month_start date not null check (extract(day from month_start)=1),
  scope text not null check (scope in ('provider','agent')),
  key text not null,
  used bigint not null check (used>0),
  primary key (workspace,month_start,scope,key)
);
alter table runa_ai_quota_internal.monthly_usage enable row level security;
revoke all on runa_ai_quota_internal.monthly_usage from public,anon,authenticated,service_role;

create function runa_ai_quota_internal.current_month()
returns date
language sql volatile security invoker
set search_path = ''
as $function$
  select date_trunc('month',clock_timestamp() at time zone 'Europe/Zurich')::date;
$function$;

create function runa_ai_quota_internal.increment_usage(
  p_workspace text,p_month date,p_scope text,p_key text,p_limit integer
)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
begin
  if p_limit=0 then return false; end if;

  insert into runa_ai_quota_internal.monthly_usage as existing (workspace,month_start,scope,key,used)
  values (p_workspace,p_month,p_scope,p_key,1)
  on conflict (workspace,month_start,scope,key) do update set used=existing.used+1
  where p_limit is null or existing.used<p_limit;
  return found;
end;
$function$;

create function runa_ai_quota_internal.reserve_call(
  p_workspace text,p_revision integer,p_provider uuid,p_agent text
)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  settings jsonb;
  provider jsonb;
  agent jsonb;
  provider_limit integer;
  agent_limit integer;
  period date;
begin
  select config into settings from public.runa_ai_hub
  where workspace=p_workspace and revision=p_revision for share;
  if not found then return 'changed'; end if;

  select item into provider from jsonb_array_elements(settings->'providers') item where item->>'id'=p_provider::text;
  if not found or provider->'enabled' is distinct from 'true'::jsonb
    or provider->>'kind' is null or provider->>'kind' not in ('local','openrouter') then return 'changed'; end if;

  if p_agent is not null then
    agent := settings->'agents'->p_agent;
    if agent->'enabled' is distinct from 'true'::jsonb then return 'changed'; end if;
    agent_limit := (agent->>'monthlyCalls')::integer;
  end if;
  provider_limit := (provider->>'monthlyCalls')::integer;
  period := runa_ai_quota_internal.current_month();

  -- Acquire the provider row before the agent row in every transaction.
  -- If the agent is at its limit, undo the provider increment as well.
  begin
    if not runa_ai_quota_internal.increment_usage(p_workspace,period,'provider',p_provider::text,provider_limit) then
      return 'provider_limit';
    end if;
    if p_agent is not null and not runa_ai_quota_internal.increment_usage(p_workspace,period,'agent',p_agent,agent_limit) then
      raise sqlstate 'P0Q01';
    end if;
  exception when sqlstate 'P0Q01' then return 'agent_limit';
  end;
  return 'reserved';
end;
$function$;

create function runa_ai_quota_internal.read_usage(p_workspace text)
returns table(scope text,key text,used bigint)
language sql security definer
set search_path = ''
as $function$
  select u.scope,u.key,u.used
  from runa_ai_quota_internal.monthly_usage u
  where u.workspace=p_workspace and u.month_start=(select runa_ai_quota_internal.current_month());
$function$;

revoke all on function runa_ai_quota_internal.current_month(),
  runa_ai_quota_internal.increment_usage(text,date,text,text,integer),
  runa_ai_quota_internal.reserve_call(text,integer,uuid,text),
  runa_ai_quota_internal.read_usage(text) from public,anon,authenticated,service_role;
grant execute on function runa_ai_quota_internal.reserve_call(text,integer,uuid,text),
  runa_ai_quota_internal.read_usage(text) to service_role;

create function public.runa_ai_reserve_model_call(p_workspace text,p_revision integer,p_provider uuid,p_agent text)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_ai_quota_internal.reserve_call(p_workspace,p_revision,p_provider,p_agent);
$function$;

create function public.runa_ai_monthly_usage(p_workspace text)
returns table(scope text,key text,used bigint)
language sql security invoker
set search_path = ''
as $function$
  select * from runa_ai_quota_internal.read_usage(p_workspace);
$function$;

revoke all on function public.runa_ai_reserve_model_call(text,integer,uuid,text),
  public.runa_ai_monthly_usage(text) from public,anon,authenticated,service_role;
grant execute on function public.runa_ai_reserve_model_call(text,integer,uuid,text),
  public.runa_ai_monthly_usage(text) to service_role;

alter table public.runa_ai_task_reviews
  drop constraint runa_ai_task_reviews_failure_check,
  drop constraint runa_ai_task_reviews_check1,
  add constraint runa_ai_task_reviews_failure_check
    check (failure in ('changed','draft_failed','review_failed','expired','draft_limit','review_limit')),
  add constraint runa_ai_task_reviews_result_check check (
    (status='running' and finished_at is null and proposal is null and review is null and failure is null)
    or (status='completed' and finished_at is not null and proposal is not null and review is not null and failure is null)
    or (status='failed' and finished_at is not null and review is null and failure is not null
      and (proposal is null or failure in ('review_failed','review_limit')))
  );

create or replace function runa_ai_task_internal.finish_review(
  p_actor uuid,p_run uuid,p_failure text,p_proposal text,p_review text
)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  task public.runa_ai_tasks%rowtype;
  run public.runa_ai_task_reviews%rowtype;
  current_hub_revision integer;
  failure_code text := p_failure;
begin
  if not runa_ai_task_internal.is_current_admin(p_actor) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into run from public.runa_ai_task_reviews where id=p_run and actor_id=p_actor;
  if not found then return 'unavailable'; end if;
  -- Use the same lock order as start_review: task, configuration, run.
  select * into task from public.runa_ai_tasks where id=run.task_id and workspace='runa-natura' for update;
  if not found then return 'unavailable'; end if;
  select revision into current_hub_revision from public.runa_ai_hub where workspace=task.workspace for share;
  select * into run from public.runa_ai_task_reviews where id=p_run and actor_id=p_actor for update;
  if not found or run.status<>'running' then return 'unavailable'; end if;

  if run.expires_at<=now() then failure_code := 'expired';
  elsif task.revision<>run.task_revision or task.status<>'in_progress' or current_hub_revision is distinct from run.hub_revision then
    failure_code := 'changed';
  end if;
  if failure_code is not null and failure_code not in ('changed','draft_failed','review_failed','expired','draft_limit','review_limit') then
    raise exception 'Invalid review failure' using errcode = '22023';
  end if;

  if failure_code is null then
    update public.runa_ai_task_reviews
    set status='completed',proposal=p_proposal,review=p_review,finished_at=now() where id=run.id;
    return 'completed';
  end if;
  update public.runa_ai_task_reviews
  set status='failed',failure=failure_code,finished_at=now(),
      proposal=case when failure_code in ('review_failed','review_limit') then p_proposal else null end
  where id=run.id;
  return failure_code;
end;
$function$;

notify pgrst, 'reload schema';
