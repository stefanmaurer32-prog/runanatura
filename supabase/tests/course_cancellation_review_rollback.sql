begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  other_session uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.cancellation_review_admin',admin_id::text,true);
  perform set_config('runa.cancellation_review_member',member_id::text,true);
  perform set_config('runa.cancellation_review_session',session_id::text,true);
  insert into public.offers(id,category_id,title,slug,min_participants,max_participants)
    values (course_id,category_id,'QA Absageprüfung','qa-cancellation-'||course_id,4,20);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status,max_participants) values
    (session_id,course_id,now()+interval '4 days',now()+interval '4 days 2 hours','scheduled',20),
    (other_session,course_id,now()+interval '5 days',now()+interval '5 days 2 hours','scheduled',20);
  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,status,payment_status,
      payment_method,payment_reference,cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775580,course_id,session_id,'QA','Cancellation','qa@example.invalid',2,30,'confirmed','paid','stripe','QA_PRIVATE_REFERENCE','none',0,false),
    (9223372036854775581,course_id,session_id,'QA','Cancellation','qa@example.invalid',1,20,'pending','unpaid','invoice',null,'none',0,false),
    (9223372036854775582,course_id,session_id,'QA','Cancellation','qa@example.invalid',1,20,'waitlisted','pending','twint',null,'none',0,false),
    (9223372036854775583,course_id,session_id,'QA','Cancellation','qa@example.invalid',1,20,'cancelled','partially_refunded','twint',null,'none',0,false),
    (9223372036854775584,course_id,session_id,'QA','Cancellation','qa@example.invalid',1,20,'cancelled','refunded','stripe',null,'none',0,false),
    (9223372036854775585,course_id,session_id,'QA','Cancellation','qa@example.invalid',1,0,'pending','unpaid',null,null,'none',0,false),
    (9223372036854775586,course_id,session_id,'QA','Cancellation','qa@example.invalid',7,20,'confirmed','paid','stripe',null,'none',0,true),
    (9223372036854775587,course_id,other_session,'QA','Cancellation','qa@example.invalid',8,20,'confirmed','paid','stripe',null,'none',0,false);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  session_id uuid := current_setting('runa.cancellation_review_session')::uuid;
  report jsonb;
  next_page jsonb;
begin
  if has_function_privilege('anon','public.runa_course_cancellation_review(uuid,integer,integer)','EXECUTE')
     or has_function_privilege('service_role','public.runa_course_cancellation_review(uuid,integer,integer)','EXECUTE') then
    raise exception 'Cancellation review is exposed to an unintended role';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.cancellation_review_member'),true);
  begin
    perform public.runa_course_cancellation_review(session_id);
    raise exception 'A member can open the administrator cancellation review';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.cancellation_review_admin'),true);
  report := public.runa_course_cancellation_review(session_id,0,2);
  next_page := public.runa_course_cancellation_review(session_id,2,2);
  if report->'totals' is distinct from '{"bookings":6,"contact_candidates":4,"confirmed_participants":2,"open_payments":2,"review_refunds":2,"recorded_refunds":1}'::jsonb
     or report #>> '{bookings,0,booking_number}' is distinct from '9223372036854775580'
     or next_page #>> '{bookings,0,booking_number}' is distinct from '9223372036854775582'
     or next_page #>> '{bookings,1,contact_candidate}' is distinct from 'false'
     or next_page->'totals' is distinct from report->'totals' then
    raise exception 'Wrong session scope, totals, pagination, or contact candidates: %',report->'totals';
  end if;
  if report::text ~ 'QA_PRIVATE_REFERENCE|qa@example.invalid|payment_reference|first_name' then
    raise exception 'The review exposed contact data or payment references';
  end if;
  if public.runa_course_cancellation_review(gen_random_uuid()) is not null
     or exists(select 1 from public.offer_sessions s where s.id=session_id and s.status<>'scheduled') then
    raise exception 'A missing session was returned or a session was changed';
  end if;
end;
$verify$;
select 'Cancellation review scope, contact candidates, exact totals, pagination, privacy and roles passed' as result;
rollback;
