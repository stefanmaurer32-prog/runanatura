begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.bulk_test_admin',admin_id::text,true);
  perform set_config('runa.bulk_test_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  booking_id uuid := gen_random_uuid();
  first_rule uuid := gen_random_uuid();
  second_rule uuid := gen_random_uuid();
  first_id uuid;
  second_id uuid;
  other_booking_id uuid;
  order_id uuid;
  first_due timestamptz := now()+interval '2 days';
  second_due timestamptz := now()+interval '5 days';
  checks jsonb;
begin
  if has_function_privilege('anon','public.runa_record_booking_email_tests(uuid,boolean,jsonb,timestamptz)','EXECUTE')
     or has_function_privilege('service_role','public.runa_record_booking_email_tests(uuid,boolean,jsonb,timestamptz)','EXECUTE') then
    raise exception 'Booking group writer is exposed to an unintended role';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.bulk_test_member'),true);
  begin
    perform public.runa_record_booking_email_tests(booking_id,true,'[]',now());
    raise exception 'A member could use the group writer';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.bulk_test_admin'),true);

  other_booking_id := public.runa_record_email_test('booking',gen_random_uuid(),null,first_rule,'ready',first_due,now());
  order_id := public.runa_record_email_test('order',booking_id,null,first_rule,'ready',first_due,now());
  checks := jsonb_build_array(
    jsonb_build_object('rule_id',first_rule,'result_code','ready','due_at',first_due),
    jsonb_build_object('rule_id',second_rule,'result_code','ready','due_at',second_due)
  );
  perform public.runa_record_booking_email_tests(booking_id,true,checks,now());
  select q.id into strict first_id from public.runa_email_test_queue q
    where q.context_kind='booking' and q.context_id=booking_id and q.rule_id=first_rule and q.due_at=first_due;
  select q.id into strict second_id from public.runa_email_test_queue q
    where q.context_kind='booking' and q.context_id=booking_id and q.rule_id=second_rule and q.due_at=second_due;

  first_due := first_due+interval '4 hours';
  second_due := second_due+interval '4 hours';
  checks := jsonb_set(jsonb_set(checks,'{0,due_at}',to_jsonb(first_due)),'{1,due_at}',to_jsonb(second_due));
  perform public.runa_record_booking_email_tests(booking_id,true,checks,now()+interval '2 seconds');
  if not exists(select 1 from public.runa_email_test_queue where id=first_id and due_at=first_due)
     or not exists(select 1 from public.runa_email_test_queue where id=second_id and due_at=second_due) then
    raise exception 'Multiple reminders were not rescheduled together';
  end if;
  begin
    perform public.runa_record_booking_email_tests(booking_id,true,jsonb_build_array(
      jsonb_build_object('rule_id',first_rule,'result_code','event_unavailable','due_at',null),
      jsonb_build_object('rule_id',second_rule,'result_code','ready','due_at',null)
    ),now()+interval '3 seconds');
    raise exception 'Invalid reminder accepted';
  exception when check_violation then null;
  end;
  if not exists(select 1 from public.runa_email_test_queue where id=first_id and due_at=first_due) then
    raise exception 'Failed group check changed an existing reminder';
  end if;

  perform public.runa_record_booking_email_tests(booking_id,true,jsonb_build_array(
    jsonb_build_object('rule_id',first_rule,'result_code','event_unavailable','due_at',null)
  ),now()+interval '4 seconds');
  if not exists(select 1 from public.runa_email_test_queue where id=first_id and result_code='event_unavailable' and due_at is null)
     or not exists(select 1 from public.runa_email_test_queue where id=second_id and result_code='rule_unavailable' and due_at is null) then
    raise exception 'Cancelled and removed reminders were not suspended correctly';
  end if;

  perform public.runa_record_email_test('booking',booking_id,null,first_rule,'ready',first_due,now()+interval '6 seconds');
  perform public.runa_record_booking_email_tests(booking_id,false,'[]',now()+interval '5 seconds');
  if not exists(select 1 from public.runa_email_test_queue where id=first_id and result_code='ready' and due_at=first_due)
     or not exists(select 1 from public.runa_email_test_queue where id=second_id and result_code='source_unavailable') then
    raise exception 'Missing booking snapshot incorrectly changed a more recent test';
  end if;
  perform public.runa_record_booking_email_tests(booking_id,false,'[]',now()+interval '7 seconds');
  if (select count(*) from public.runa_email_test_queue where id in (first_id,second_id) and result_code='source_unavailable')<>2
     or (select count(*) from public.runa_email_test_queue where id in (other_booking_id,order_id) and result_code='ready')<>2 then
    raise exception 'Group refresh affected a different booking or context';
  end if;
end;
$verify$;
select 'Booking group schedule, rollback, missing rules, freshness, context scope and permissions passed' as result;
rollback;
