-- Test only. Configuration, planned dates and generated recommendations are rolled back.
begin;
select set_config('runa.schedule_admin',(
  select r.user_id::text from public.user_roles r join auth.users u on u.id=r.user_id
  where r.role in ('admin','superadmin') and u.email_confirmed_at is not null and not u.is_anonymous limit 1
),true);
select set_config('runa.schedule_member',(
  select user_id::text from public.user_roles where role='member' limit 1
),true);
with test_hub as (
  update public.runa_ai_hub set config=jsonb_set(config,'{agents}','{
    "analyse":{"name":"Business-Analyst","mission":"Synthetischer Laufplanungstest","enabled":true,"cadence":"monthly"},
    "qualitaet":{"name":"Qualitätsprüfung","mission":"Synthetische Prüfung","enabled":true,"cadence":"weekly"},
    "produkt":{"name":"Unbenutzter Agent","enabled":false,"cadence":"weekly"}
  }'),revision=revision+1 where workspace='runa-natura' returning revision
)
select set_config('runa.schedule_hub_revision',revision::text,true) from test_hub;

do $dates$
begin
  if runa_member_access.next_ai_schedule_date('2026-01-31','monthly','2026-01-31')<>date '2026-02-28'
    or runa_member_access.next_ai_schedule_date('2026-01-31','monthly','2026-02-28')<>date '2026-03-31'
    or runa_member_access.next_ai_schedule_date('2028-01-31','monthly','2028-02-28')<>date '2028-02-29'
    or runa_member_access.next_ai_schedule_date('2026-01-31','quarterly','2026-10-30')<>date '2026-10-31'
    or runa_member_access.next_ai_schedule_date('2026-01-31','quarterly','2026-10-31')<>date '2027-01-31'
    or runa_member_access.next_ai_schedule_date('2026-01-01','weekly','2026-01-28')<>date '2026-01-29'
    or runa_member_access.next_ai_schedule_date('2026-01-01','daily','2026-10-31')<>date '2026-11-01' then
    raise exception 'Recurrence calculation drifted from the original date';
  end if;
end;
$dates$;

set local role authenticated;
do $checks$
declare
  hub int := current_setting('runa.schedule_hub_revision')::int;
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
  outcome jsonb;
  created_task uuid;
begin
  if has_function_privilege('anon','public.runa_ai_set_schedule(text,integer,integer,date)','EXECUTE')
    or has_function_privilege('anon','public.runa_ai_take_schedule(text,integer,integer)','EXECUTE')
    or has_table_privilege('authenticated','public.runa_ai_agent_schedules','INSERT')
    or has_table_privilege('authenticated','public.runa_ai_agent_schedules','UPDATE') then
    raise exception 'Schedule access bypasses administrator checks';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.schedule_admin'),true);
  if public.runa_ai_set_schedule('analyse',0,hub-1,today) is distinct from 'changed'
    or public.runa_ai_set_schedule('analyse',0,hub,today-1) is distinct from 'invalid'
    or public.runa_ai_set_schedule('produkt',0,hub,today) is distinct from 'agent'
    or public.runa_ai_set_schedule('analyse',0,hub,today) is distinct from 'saved'
    or public.runa_ai_set_schedule('analyse',0,hub,today) is distinct from 'changed'
    or public.runa_ai_set_schedule('qualitaet',0,hub,today+1) is distinct from 'saved' then
    raise exception 'Invalid, stale or duplicate schedule setup';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.schedule_member'),true);
  if exists(select 1 from public.runa_ai_agent_schedules) then raise exception 'A member can read schedules'; end if;
  begin
    perform public.runa_ai_set_schedule('analyse',1,hub,null);
    raise exception 'A member can modify schedules';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_ai_take_schedule('analyse',1,hub);
    raise exception 'A member can take schedule dates';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.schedule_admin'),true);
  if public.runa_ai_take_schedule('qualitaet',1,hub)->>'status' is distinct from 'not_due'
    or public.runa_ai_set_schedule('qualitaet',1,hub,null) is distinct from 'paused'
    or public.runa_ai_take_schedule('qualitaet',2,hub)->>'status' is distinct from 'changed' then
    raise exception 'Future or paused dates could be taken';
  end if;

  outcome := public.runa_ai_take_schedule('analyse',1,hub);
  created_task := (outcome->>'task_id')::uuid;
  if outcome->>'status' is distinct from 'taken' or created_task is null
    or public.runa_ai_take_schedule('analyse',1,hub)->>'status' is distinct from 'changed'
    or public.runa_ai_take_schedule('analyse',2,hub)->>'status' is distinct from 'not_due'
    or public.runa_ai_set_schedule('analyse',2,hub,today) is distinct from 'already_taken' then
    raise exception 'Duplicate recommendation or invalid follow-up date';
  end if;
  if not exists (select 1 from public.runa_ai_agent_schedules
      where agent_id='analyse' and last_task_id=created_task and last_due_on=today and next_on>today)
    or not exists(select 1 from public.runa_ai_tasks t
      where t.id=created_task and t.status='recommendation' and t.agent_id='analyse'
      and t.due_on=today and t.details='Synthetischer Laufplanungstest')
    or not exists(select 1 from public.runa_ai_task_events e
      where e.task_id=created_task and e.event_kind='created' and e.to_status='recommendation'
      and e.actor_id=current_setting('runa.schedule_admin')::uuid) then
    raise exception 'Schedule did not use the regular recommendation and audit flow';
  end if;
  if public.runa_ai_set_schedule('analyse',2,hub,
      (select next_on from public.runa_ai_agent_schedules where agent_id='analyse')) is distinct from 'saved' then
    raise exception 'Saving the same date failed';
  end if;
  if not exists(select 1 from public.runa_ai_agent_schedules where agent_id='analyse' and anchor_on=today and revision=3) then
    raise exception 'Saving an unchanged date shifted the original recurrence anchor';
  end if;
end;
$checks$;
reset role;

update public.runa_ai_hub set config=jsonb_set(config,'{agents,analyse,cadence}','"weekly"'),revision=revision+1
where workspace='runa-natura';
set local role authenticated;
do $changed_interval$
declare
  hub int := current_setting('runa.schedule_hub_revision')::int+1;
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.schedule_admin'),true);
  if public.runa_ai_take_schedule('analyse',3,hub-1)->>'status' is distinct from 'changed'
    or public.runa_ai_take_schedule('analyse',3,hub)->>'status' is distinct from 'agent' then
    raise exception 'A changed interval did not require a new start date';
  end if;
  if public.runa_ai_set_schedule('analyse',3,hub,today+1) is distinct from 'saved' then
    raise exception 'A new start date was rejected after changing the interval';
  end if;
  if not exists (select 1 from public.runa_ai_agent_schedules
      where agent_id='analyse' and cadence='weekly' and anchor_on=today+1 and last_due_on=today) then
    raise exception 'The new interval did not preserve the last recommendation';
  end if;
end;
$changed_interval$;
reset role;
rollback;
select 'passed' as ai_agent_schedules_rollback,booking_mode from public.booking_security_settings where id=1;
