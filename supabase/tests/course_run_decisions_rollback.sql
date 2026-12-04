begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.decision_admin',admin_id::text,true);
  perform set_config('runa.decision_member',member_id::text,true);
  perform set_config('runa.decision_session',session_id::text,true);
  insert into public.offers(id,category_id,title,slug,min_participants,max_participants,run_warning_days,run_decision_days)
    values (course_id,category_id,'Verlauf Testkurs','run-decision-'||course_id,4,12,7,5);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status,max_participants)
    values (session_id,course_id,now()+interval '4 days',now()+interval '4 days 2 hours','scheduled',12);
  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,status,
      cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775610,course_id,session_id,'QA','Run','qa@example.invalid',2,0,'confirmed','none',0,false),
    (9223372036854775611,course_id,session_id,'QA','Run','qa@example.invalid',7,0,'confirmed','none',0,true);
end;
$fixtures$;

set local role authenticated;
do $first$
declare
  session_id uuid := current_setting('runa.decision_session')::uuid;
  snapshot jsonb;
  version text;
begin
  if has_table_privilege('authenticated','runa_booking_access.course_run_decisions','SELECT') or
     has_table_privilege('authenticated','runa_booking_access.course_run_decisions','INSERT') or
     has_function_privilege('anon','public.runa_course_run_decisions(uuid[],integer)','EXECUTE') or
     has_function_privilege('anon','public.runa_record_course_run_decision(uuid,integer,text,text,text)','EXECUTE') then
    raise exception 'Direct or anonymous decision access is available';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.decision_member'),true);
  begin
    perform public.runa_course_run_decisions(array[session_id],0);
    raise exception 'A member can read decisions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_record_course_run_decision(session_id,0,repeat('0',32),'proceed','reason');
    raise exception 'A member can record decisions';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.decision_admin'),true);
  snapshot := public.runa_course_run_decisions(array[session_id],0)->0;
  version := snapshot->>'check_version';
  if snapshot->>'confirmed' is distinct from '2' or snapshot->>'revision' is distinct from '0'
     or snapshot->>'eligible' is distinct from 'true' then
    raise exception 'Incorrect real attendance or initial state';
  end if;
  if public.runa_record_course_run_decision(session_id,0,version,'proceed','  ') is distinct from 'reason_required'
     or public.runa_record_course_run_decision(session_id,0,version,'cancel_review',null) is distinct from 'reason_required'
     or public.runa_record_course_run_decision(session_id,0,version,'withdraw',null) is distinct from 'ineligible' then
    raise exception 'Missing justification or non-existent decision was accepted';
  end if;
  if public.runa_record_course_run_decision(session_id,0,version,'proceed','Kleingruppe ist sinnvoll') is distinct from 'saved' then
    raise exception 'Manual exception was not saved';
  end if;
  if public.runa_record_course_run_decision(session_id,0,version,'cancel_review','stale form') is distinct from 'changed' then
    raise exception 'Old form overwrote the recorded exception';
  end if;
  snapshot := public.runa_course_run_decisions(array[session_id])->0;
  if snapshot->>'decision' is distinct from 'proceed' or snapshot->>'needs_review' is distinct from 'false'
     or snapshot ? 'history' or snapshot ? 'note' or snapshot ? 'configuration' then
    raise exception 'Invalid or excessive summary fields';
  end if;
  perform set_config('runa.decision_first_version',version,true);
end;
$first$;

reset role;
update public.bookings set participants=1 where booking_number=9223372036854775610;

set local role authenticated;
do $changed$
declare
  session_id uuid := current_setting('runa.decision_session')::uuid;
  snapshot jsonb;
  version text;
  original_appointment text;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.decision_admin'),true);
  snapshot := public.runa_course_run_decisions(array[session_id],0)->0;
  if snapshot->>'needs_review' is distinct from 'true' or snapshot->>'confirmed' is distinct from '1'
     or snapshot#>>'{history,0,confirmed}' is distinct from '2' then
    raise exception 'Declining attendance did not flag the previous decision';
  end if;
  original_appointment := snapshot->>'starts_at';
  version := snapshot->>'check_version';
  if public.runa_record_course_run_decision(session_id,1,current_setting('runa.decision_first_version'),'cancel_review','stale attendance') is distinct from 'changed' then
    raise exception 'Attendance snapshot was not checked before saving';
  end if;
  if public.runa_record_course_run_decision(session_id,1,version,'proceed','Auch für eine Person sinnvoll') is distinct from 'saved' then
    raise exception 'Exception could not be confirmed again';
  end if;
  update public.offer_sessions s set starts_at=s.starts_at+interval '2 days',ends_at=s.ends_at+interval '2 days'
    where s.id=session_id;
  snapshot := public.runa_course_run_decisions(array[session_id],0)->0;
  if snapshot->>'needs_review' is distinct from 'true'
     or snapshot#>>'{history,0,starts_at}' is distinct from original_appointment then
    raise exception 'Rescheduling did not preserve and invalidate the decision appropriately';
  end if;
  if public.runa_record_course_run_decision(session_id,2,version,'cancel_review','stale appointment') is distinct from 'changed' then
    raise exception 'Outdated appointment snapshot was accepted';
  end if;
  version := snapshot->>'check_version';
  if public.runa_record_course_run_decision(session_id,2,version,'cancel_review','Zu wenig bestätigte Plätze') is distinct from 'saved' then
    raise exception 'Internal cancellation proposal was not stored';
  end if;
  if public.runa_record_course_run_decision(session_id,3,version,'withdraw','Alternative gefunden') is distinct from 'saved' then
    raise exception 'Decision could not be withdrawn';
  end if;
  snapshot := public.runa_course_run_decisions(array[session_id],0)->0;
  if snapshot->>'decision' is distinct from 'withdraw' or jsonb_array_length(snapshot->'history')<>4
     or snapshot#>>'{history,0,note}' is distinct from 'Alternative gefunden'
     or snapshot#>>'{history,1,decision}' is distinct from 'cancel_review'
     or snapshot#>>'{history,3,note}' is distinct from 'Kleingruppe ist sinnvoll' then
    raise exception 'Decision history was not retained';
  end if;
  snapshot := public.runa_course_run_decisions(array[session_id],1)->0;
  if jsonb_array_length(snapshot->'history')<>3 or snapshot#>>'{history,0,decision}' is distinct from 'cancel_review' then
    raise exception 'Decision history offset was not applied';
  end if;
  if not exists(select 1 from public.offer_sessions s where s.id=session_id and s.status='scheduled')
     or not exists(select 1 from public.bookings b where b.booking_number=9223372036854775610 and b.status='confirmed') then
    raise exception 'Internal decision altered a session or booking lifecycle';
  end if;
  update public.offer_sessions s set status='cancelled' where s.id=session_id;
  if public.runa_record_course_run_decision(session_id,4,version,'proceed','unavailable') is distinct from 'ineligible' then
    raise exception 'Cancelled sessions were eligible for a new decision';
  end if;
end;
$changed$;
select 'Course decision privacy, justification, concurrency, rescheduling, attendance, history and status isolation passed' as result;
rollback;
