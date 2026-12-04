-- Test runs and configuration changes are discarded at rollback.
begin;
select set_config('runa.review_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true);
select set_config('runa.review_member',(select user_id::text from public.user_roles where role='member' limit 1),true);
with changed as (
  update public.runa_ai_hub
  set config=jsonb_set(config,'{agents}','{"analyse":{"enabled":true},"qualitaet":{"enabled":true}}',true),revision=revision+1
  where workspace='runa-natura' returning revision
)
select set_config('runa.review_hub_revision',revision::text,true) from changed;
with active as (
  insert into public.runa_ai_tasks(workspace,title,status,revision,agent_id)
  values('runa-natura','Aufgabe in Bearbeitung','in_progress',4,'analyse') returning id
)
select set_config('runa.review_active_task',id::text,true) from active;
with queued as (
  insert into public.runa_ai_tasks(workspace,title,status,revision,agent_id)
  values('runa-natura','Aufgabe wartet auf Freigabe','review',2,'analyse') returning id
)
select set_config('runa.review_queued_task',id::text,true) from queued;

set local role service_role;
do $service$
declare
  actor uuid := current_setting('runa.review_admin')::uuid;
  member_id uuid := current_setting('runa.review_member')::uuid;
  job uuid := current_setting('runa.review_active_task')::uuid;
  hub int := current_setting('runa.review_hub_revision')::int;
  r jsonb;
  run_id uuid;
begin
  if has_function_privilege('authenticated','public.runa_ai_start_task_review(uuid,uuid,integer,integer,text)','EXECUTE')
    or has_function_privilege('anon','public.runa_ai_finish_task_review(uuid,uuid,text,text,text)','EXECUTE')
    or has_table_privilege('authenticated','public.runa_ai_task_reviews','INSERT') then
    raise exception 'Browser could forge agent results';
  end if;
  begin
    perform public.runa_ai_start_task_review(member_id,job,4,hub,'qualitaet');
    raise exception 'Member could reserve a collaboration run';
  exception when insufficient_privilege then null;
  end;
  if public.runa_ai_start_task_review(actor,current_setting('runa.review_queued_task')::uuid,2,hub,'qualitaet')->>'status'<>'changed'
    or public.runa_ai_start_task_review(actor,job,3,hub,'qualitaet')->>'status'<>'changed'
    or public.runa_ai_start_task_review(actor,job,4,hub-1,'qualitaet')->>'status'<>'changed'
    or public.runa_ai_start_task_review(actor,job,4,hub,'analyse')->>'status'<>'ineligible' then
    raise exception 'Unapproved, stale or self-review task was accepted';
  end if;
  r := public.runa_ai_start_task_review(actor,job,4,hub,'qualitaet');
  run_id := (r->>'id')::uuid;
  if r->>'status'<>'started' or run_id is null
    or public.runa_ai_start_task_review(actor,job,4,hub,'qualitaet')->>'status'<>'busy' then
    raise exception 'Active run was not reserved exclusively';
  end if;
  if public.runa_ai_finish_task_review(actor,run_id,null,'Vorschlag aus Rollback','Prüfung aus Rollback')<>'completed'
    or public.runa_ai_finish_task_review(actor,run_id,null,'Nachträglicher Ersatz','Nicht speichern')<>'unavailable' then
    raise exception 'Completed review was not sealed';
  end if;
  perform set_config('runa.review_completed',run_id::text,true);

  r := public.runa_ai_start_task_review(actor,job,4,hub,'qualitaet');
  if public.runa_ai_finish_task_review(actor,(r->>'id')::uuid,'review_failed','Erhaltener Vorschlag',null)<>'review_failed' then
    raise exception 'Reviewer failure lost its result status';
  end if;
  r := public.runa_ai_start_task_review(actor,job,4,hub,'qualitaet');
  perform set_config('runa.review_stale',r->>'id',true);
end;
$service$;
reset role;

update public.runa_ai_task_reviews set expires_at=now()-interval '1 second' where id=current_setting('runa.review_stale')::uuid;
set local role service_role;
do $resume$
declare
  actor uuid := current_setting('runa.review_admin')::uuid;
  job uuid := current_setting('runa.review_active_task')::uuid;
  hub int := current_setting('runa.review_hub_revision')::int;
  r jsonb := public.runa_ai_start_task_review(actor,job,4,hub,'qualitaet');
begin
  if r->>'status'<>'started' then raise exception 'Expired lease blocked retry'; end if;
  perform set_config('runa.review_changed',r->>'id',true);
end;
$resume$;
reset role;

update public.runa_ai_tasks set revision=5 where id=current_setting('runa.review_active_task')::uuid;
set local role service_role;
do $changed$
begin
  if public.runa_ai_finish_task_review(current_setting('runa.review_admin')::uuid,current_setting('runa.review_changed')::uuid,
    null,'Veralteter Vorschlag','Veraltete Prüfung')<>'changed' then
    raise exception 'Changed task accepted a stale review';
  end if;
end;
$changed$;
reset role;

set local role service_role;
do $configuration$
declare
  r jsonb := public.runa_ai_start_task_review(
    current_setting('runa.review_admin')::uuid,current_setting('runa.review_active_task')::uuid,5,
    current_setting('runa.review_hub_revision')::int,'qualitaet'
  );
begin
  if r->>'status'<>'started' then raise exception 'Cannot start review before configuration change'; end if;
  perform set_config('runa.review_changed_hub',r->>'id',true);
end;
$configuration$;
reset role;

update public.runa_ai_hub set revision=revision+1 where workspace='runa-natura';
set local role service_role;
do $stale_configuration$
begin
  if public.runa_ai_finish_task_review(current_setting('runa.review_admin')::uuid,current_setting('runa.review_changed_hub')::uuid,
    null,'Vorschlag aus alter Konfiguration','Prüfung aus alter Konfiguration')<>'changed' then
    raise exception 'Changed configuration accepted a stale review';
  end if;
end;
$stale_configuration$;
reset role;

set local role authenticated;
do $reads$
declare
  job uuid := current_setting('runa.review_active_task')::uuid;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.review_member'),true);
  if exists(select 1 from public.runa_ai_task_reviews where task_id=job) then
    raise exception 'Member can read collaboration reports';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.review_admin'),true);
  if (select count(*) from public.runa_ai_task_reviews where task_id=job)<>5
    or not exists(select 1 from public.runa_ai_task_reviews
      where id=current_setting('runa.review_completed')::uuid and proposal='Vorschlag aus Rollback' and review='Prüfung aus Rollback')
    or not exists(select 1 from public.runa_ai_task_reviews where task_id=job and failure='review_failed' and proposal='Erhaltener Vorschlag' and review is null)
    or (select count(*) from public.runa_ai_task_reviews where task_id=job and failure='changed' and proposal is null and review is null)<>2
    or not exists(select 1 from public.runa_ai_task_reviews where task_id=job and failure='expired')
    or not exists(select 1 from public.runa_ai_tasks where id=job and revision=5 and status='in_progress') then
    raise exception 'Review did not preserve task, report, failure and recovery states';
  end if;
end;
$reads$;
reset role;
rollback;
select 'passed' as ai_task_reviews_rollback,booking_mode from public.booking_security_settings where id=1;
