begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.shift_email_admin',admin_id::text,true);
  perform set_config('runa.shift_email_member',member_id::text,true);
  perform set_config('runa.shift_email_offer',course_id::text,true);
  perform set_config('runa.shift_email_session',session_id::text,true);
  insert into public.offers(id,category_id,title,slug) values
    (course_id,(select id from public.offer_categories order by id limit 1),'Test Terminverschiebung','qa-shift-email-'||course_id);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status)
    values (session_id,course_id,now()+interval '5 days',now()+interval '5 days 2 hours','scheduled');
  insert into public.bookings(booking_number,offer_id,session_id,user_id,first_name,last_name,email,participants,
    unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking)
    overriding system value values
    (9223372036854775381,course_id,session_id,member_id,'QA','Mitglied','qa-shift-member@example.invalid',1,0,'confirmed','none',0,false),
    (9223372036854775382,course_id,session_id,null,'QA','Gast','qa-shift-guest@example.invalid',1,0,'confirmed','none',0,false);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  session_id uuid := current_setting('runa.shift_email_session')::uuid;
  course_id uuid := current_setting('runa.shift_email_offer')::uuid;
  member_response uuid;
  guest_response uuid;
  test_rule uuid;
  template_id uuid;
  data jsonb;
  checks jsonb;
  version timestamptz;
begin
  if has_function_privilege('anon','public.runa_session_change_email_contexts(uuid,uuid,integer)','EXECUTE')
     or has_function_privilege('anon','public.runa_record_session_change_email_tests(uuid[],jsonb,timestamptz)','EXECUTE')
     or has_function_privilege('anon','public.runa_session_change_email_test_labels(uuid[])','EXECUTE') then
    raise exception 'Anonymous e-mail test access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.shift_email_member'),true);
  begin
    perform public.runa_session_change_email_contexts(session_id);
    raise exception 'A member could see other recipients';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_record_session_change_email_tests(array[]::uuid[],'[]',now());
    raise exception 'A member could write test results';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.shift_email_admin'),true);

  select t.id into strict template_id from public.runa_email_templates t where t.event_key='kurs_verschiebung' and t.trashed_at is null order by t.id limit 1;
  insert into public.runa_email_schedule_rules(title,template_id,offer_id,trigger_event,condition_key,offset_unit,offset_amount)
    values ('SQL Terminverschiebung',template_id,course_id,'course_rescheduled','session_response_pending','minutes',0)
    returning id into test_rule;
  begin
    insert into public.runa_email_schedule_rules(title,template_id,offer_id,trigger_event,condition_key,offset_unit,offset_amount)
      values ('Ungültige Richtung',template_id,course_id,'course_rescheduled','session_response_pending','minutes',-1);
    raise exception 'A notification was allowed before the change';
  exception when check_violation then null;
  end;
  select s.updated_at into strict version from public.offer_sessions s where s.id=session_id;
  if public.runa_apply_session_change(session_id,version,now()+interval '6 days') is distinct from 'saved' then raise exception 'Fixture change failed'; end if;
  data := public.runa_session_change_email_contexts(session_id);
  member_response := (data#>>'{0,id}')::uuid;
  guest_response := (data#>>'{1,id}')::uuid;
  if jsonb_array_length(data)<>2 or data#>>'{0,has_account}' is distinct from 'true' or data#>>'{1,has_account}' is distinct from 'false'
     or data#>>'{0,current_change}' is distinct from 'true' then raise exception 'Wrong account and guest eligibility'; end if;
  checks := jsonb_build_array(
    jsonb_build_object('response_id',member_response,'rule_id',test_rule,'result_code','ready','due_at',now()),
    jsonb_build_object('response_id',guest_response,'rule_id',test_rule,'result_code','draft_only','due_at',now())
  );
  begin
    perform public.runa_record_session_change_email_tests(array[member_response],checks,now());
    raise exception 'Out of scope test accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.runa_record_session_change_email_tests(array[member_response,guest_response],checks,now());
  perform public.runa_record_session_change_email_tests(array[member_response,guest_response],checks,now()+interval '2 seconds');
  if (select count(*) from public.runa_email_test_queue q where q.context_kind='session_change'
      and q.context_id in (member_response,guest_response) and q.rule_id=test_rule)<>2 then
    raise exception 'Duplicate entries were generated for the shift';
  end if;
  perform public.runa_record_session_change_email_tests(array[member_response],'[]',now()+interval '1 second');
  if not exists(select 1 from public.runa_email_test_queue q where q.context_id=member_response and q.result_code='ready') then
    raise exception 'An older evaluation overwrote the current result';
  end if;
  if not exists(select 1 from public.runa_session_change_email_test_labels(array[member_response]) l where l.booking_number='9223372036854775381') then
    raise exception 'A test row could not be identified by its booking number';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.shift_email_member'),true);
  if public.runa_write_session_change_response(member_response,0,'accept') is distinct from 'accepted' then raise exception 'Member response failed'; end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.shift_email_admin'),true);
  if public.runa_session_change_email_contexts(null,member_response)#>>'{0,state}' is distinct from 'accepted' then
    raise exception 'Rechecking email scope did not see the customer response';
  end if;
  select s.updated_at into strict version from public.offer_sessions s where s.id=session_id;
  if public.runa_apply_session_change(session_id,version,now()+interval '7 days') is distinct from 'saved' then raise exception 'Second fixture change failed'; end if;
  if public.runa_session_change_email_contexts(null,member_response)#>>'{0,current_change}' is distinct from 'false'
     or public.runa_session_change_email_contexts(session_id)#>>'{0,id}' = member_response::text then
    raise exception 'A superseded event was returned as the current change';
  end if;
end;
$verify$;
select 'Session change rules, context scope, partial batch protection, idempotence, response and supersession passed' as result;
rollback;
