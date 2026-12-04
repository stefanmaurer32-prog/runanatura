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
  perform set_config('runa.queue_admin',admin_id::text,true);
  perform set_config('runa.queue_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  context_id uuid := gen_random_uuid();
  rule_id uuid := gen_random_uuid();
  test_id uuid;
  repeated_id uuid;
  first_package uuid := gen_random_uuid();
  second_package uuid := gen_random_uuid();
  first_membership uuid;
  second_membership uuid;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.queue_admin'),true);
  test_id := public.runa_record_email_test('booking',context_id,null,rule_id,'ready',now()+interval '2 hours',now());
  repeated_id := public.runa_record_email_test('booking',context_id,null,rule_id,'ready',now()+interval '4 hours',now()+interval '1 second');
  if test_id is null or repeated_id is distinct from test_id
     or not exists(select 1 from public.runa_email_test_queue q where q.id=test_id and q.due_at=now()+interval '4 hours') then
    raise exception 'Repeated booking test did not update the same entry';
  end if;
  repeated_id := public.runa_record_email_test('booking',context_id,null,rule_id,'event_unavailable',null,now());
  if repeated_id is distinct from test_id
     or not exists(select 1 from public.runa_email_test_queue q where q.id=test_id and q.result_code='ready') then
    raise exception 'Stale result overwrote the newer check';
  end if;
  update public.runa_email_test_queue set result_code='event_unavailable',due_at=null,checked_at=now()+interval '2 seconds'
    where id=test_id and checked_at=now()+interval '1 second';
  if not found then raise exception 'An administrator could not suspend the test entry'; end if;

  first_membership := public.runa_record_email_test('membership',context_id,first_package,rule_id,'draft_only',null,now());
  second_membership := public.runa_record_email_test('membership',context_id,second_package,rule_id,'draft_only',null,now());
  if first_membership is null or second_membership is null or first_membership=second_membership then
    raise exception 'Distinct membership packages shared a test entry';
  end if;
  begin
    perform public.runa_record_email_test('membership',context_id,null,rule_id,'draft_only',null,now());
    raise exception 'A membership test accepted a missing package';
  exception when check_violation then null;
  end;
  begin
    perform public.runa_record_email_test('order',context_id,first_package,rule_id,'draft_only',null,now());
    raise exception 'An order test accepted a package';
  exception when check_violation then null;
  end;
  begin
    perform public.runa_record_email_test('order',context_id,null,rule_id,'ready',null,now());
    raise exception 'A ready test accepted a missing due date';
  exception when check_violation then null;
  end;

  if has_table_privilege('anon','public.runa_email_test_queue','SELECT')
     or has_function_privilege('anon','public.runa_record_email_test(text,uuid,uuid,uuid,text,timestamptz,timestamptz)','EXECUTE')
     or has_table_privilege('service_role','public.runa_email_test_queue','SELECT') then
    raise exception 'A queue entry or writer is exposed to an unintended role';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.queue_member'),true);
  if exists (select 1 from public.runa_email_test_queue q where q.id=test_id) then
    raise exception 'A member can read an admin entry';
  end if;
  update public.runa_email_test_queue set result_code='draft_only' where id=test_id;
  if found then raise exception 'A member can edit an admin entry'; end if;
  delete from public.runa_email_test_queue where id=test_id;
  if found then raise exception 'A member can delete an admin entry'; end if;
  begin
    perform public.runa_record_email_test('booking',context_id,null,rule_id,'event_unavailable',null,now());
    raise exception 'A member could use the test writer';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.queue_admin'),true);
  delete from public.runa_email_test_queue where id=test_id;
  if not found then raise exception 'An administrator could not remove the test entry'; end if;
end;
$verify$;
select 'Test queue permissions, deduplication, suspension, stale updates and package scope passed' as result;
rollback;
