-- Synthetic bookings, participation confirmations and awards are discarded at rollback.
begin;
do $fixtures$
declare
  admin_id uuid;
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  workshop uuid := gen_random_uuid();
  coaching uuid := gen_random_uuid();
  completed_session uuid := gen_random_uuid();
  future_session uuid := gen_random_uuid();
  coaching_session uuid := gen_random_uuid();
  first_booking uuid := gen_random_uuid();
  duplicate_booking uuid := gen_random_uuid();
  test_booking uuid := gen_random_uuid();
  cancelled_booking uuid := gen_random_uuid();
  future_booking uuid := gen_random_uuid();
  coaching_booking uuid := gen_random_uuid();
  rule uuid := gen_random_uuid();
begin
  select r.user_id into strict admin_id from public.user_roles r join auth.users u on u.id=r.user_id
  where r.role in ('admin','superadmin') and u.email_confirmed_at is not null and not u.is_anonymous limit 1;

  perform set_config('runa.workshop_admin',admin_id::text,true);
  perform set_config('runa.workshop_member',member_id::text,true);
  perform set_config('runa.workshop_other',other_id::text,true);
  perform set_config('runa.workshop_session',completed_session::text,true);
  perform set_config('runa.workshop_first',first_booking::text,true);
  perform set_config('runa.workshop_duplicate',duplicate_booking::text,true);
  perform set_config('runa.workshop_test',test_booking::text,true);
  perform set_config('runa.workshop_cancelled',cancelled_booking::text,true);
  perform set_config('runa.workshop_future',future_booking::text,true);
  perform set_config('runa.workshop_coaching',coaching_booking::text,true);
  perform set_config('runa.workshop_award',rule::text,true);

  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (member_id,member_id||'@example.invalid',now(),false),(other_id,other_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values(member_id,'member'),(other_id,'member');

  insert into public.offers(id,category_id,title,slug) values
    (workshop,(select id from public.offer_categories where slug='naturworkshops'),'Test Naturworkshop','test-workshop-'||workshop),
    (coaching,(select id from public.offer_categories where slug='einzelcoaching'),'Test Einzelcoaching','test-coach-'||coaching);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status) values
    (completed_session,workshop,now()-interval '4 hours',now()-interval '3 hours','completed'),
    (future_session,workshop,now()+interval '1 hour',now()+interval '2 hours','scheduled'),
    (coaching_session,coaching,now()-interval '4 hours',now()-interval '3 hours','completed');
  insert into public.bookings
    (id,booking_number,offer_id,session_id,user_id,first_name,last_name,email,participants,unit_price,status,
     cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (first_booking,9223372036854775680,workshop,completed_session,member_id,'QA','Workshop','qa@example.invalid',2,0,'confirmed','none',0,false),
    (duplicate_booking,9223372036854775681,workshop,completed_session,member_id,'QA','Workshop','qa@example.invalid',1,0,'completed','none',0,false),
    (test_booking,9223372036854775682,workshop,completed_session,member_id,'QA','Workshop','qa@example.invalid',1,0,'confirmed','none',0,true),
    (cancelled_booking,9223372036854775683,workshop,completed_session,member_id,'QA','Workshop','qa@example.invalid',1,0,'cancelled','none',0,false),
    (future_booking,9223372036854775684,workshop,future_session,member_id,'QA','Workshop','qa@example.invalid',1,0,'confirmed','none',0,false),
    (coaching_booking,9223372036854775685,coaching,coaching_session,member_id,'QA','Workshop','qa@example.invalid',1,0,'confirmed','none',0,false);
  insert into public.runa_growth_award_rules(id,title,message,metric,threshold,active)
  values(rule,'Geprüfte Testteilnahme','Test für die Vergabe.','confirmed_workshop',1,true);
end;
$fixtures$;

set local role authenticated;
do $attendance$
declare
  first_booking uuid := current_setting('runa.workshop_first')::uuid;
  duplicate_booking uuid := current_setting('runa.workshop_duplicate')::uuid;
  visit uuid;
  report jsonb;
  receipt jsonb;
  prior_bookings bigint;
begin
  if has_table_privilege('authenticated','public.runa_workshop_attendance','SELECT')
    or has_table_privilege('authenticated','public.runa_workshop_attendance','INSERT')
    or has_function_privilege('anon','public.runa_set_workshop_attendance(uuid,integer,boolean)','EXECUTE') then
    raise exception 'Workshop confirmation is accessible without an administrator';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_member'),true);
  begin
    perform public.runa_set_workshop_attendance(first_booking,0,true);
    raise exception 'A member could confirm their own workshop';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_workshop_attendance_for_admin(array[first_booking]);
    raise exception 'A member could read the admin attendance record';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_admin'),true);
  select sum((item->>'confirmed_workshop_bookings')::bigint) into prior_bookings
  from jsonb_array_elements(public.runa_business_activity(3)->'months') item;
  foreach visit in array array[current_setting('runa.workshop_test')::uuid,current_setting('runa.workshop_cancelled')::uuid,
     current_setting('runa.workshop_future')::uuid,current_setting('runa.workshop_coaching')::uuid] loop
    if public.runa_set_workshop_attendance(visit,0,true) is distinct from 'ineligible' then
      raise exception 'An ineligible booking was accepted';
    end if;
  end loop;
  if public.runa_set_workshop_attendance(first_booking,0,true) is distinct from 'confirmed'
    or public.runa_set_workshop_attendance(duplicate_booking,0,true) is distinct from 'confirmed' then
    raise exception 'A completed workshop could not be recorded';
  end if;
  if public.runa_set_workshop_attendance(first_booking,0,true) is distinct from 'changed'
    or public.runa_set_workshop_attendance(first_booking,0,false) is distinct from 'changed' then
    raise exception 'Stale write was accepted';
  end if;
  if not exists(select 1 from public.runa_workshop_attendance_for_admin(array[first_booking]) where confirmed and revision=1) then
    raise exception 'Admin projection did not show confirmation';
  end if;

  if (select sum((item->>'confirmed_workshop_bookings')::bigint)
    from jsonb_array_elements(public.runa_business_activity(3)->'months') item) is distinct from prior_bookings+2 then
    raise exception 'Business overview does not aggregate confirmed workshop bookings';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_member'),true);
  report := public.runa_growth_overview('year');
  receipt := public.get_my_bookings();
  if report->'totals'->>'confirmed_workshop' is distinct from '1'
    or report->'totals'->>'workshop' is not null
    or (select count(*) from jsonb_array_elements(receipt) item where item->>'workshop_attended'='true')<>2
    or not exists(select 1 from public.runa_growth_awards where rule_id=current_setting('runa.workshop_award')::uuid) then
    raise exception 'Workshop attendance was not counted once as an award and development event';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_other'),true);
  if public.runa_growth_overview('year')->'totals'->>'confirmed_workshop' is not null
    or public.get_my_bookings()<>'[]'::jsonb then
    raise exception 'Another member could see workshop data';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_admin'),true);
  if public.runa_set_workshop_attendance(duplicate_booking,1,false) is distinct from 'removed' then
    raise exception 'A confirmation could not be reversed';
  end if;
end;
$attendance$;
reset role;

update public.offer_sessions set starts_at=starts_at-interval '15 minutes'
where id=current_setting('runa.workshop_session')::uuid;
set local role authenticated;
do $rescheduled$
declare
  first_booking uuid := current_setting('runa.workshop_first')::uuid;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_member'),true);
  if public.runa_growth_overview('year')->'totals'->>'confirmed_workshop' is not null then
    raise exception 'A rescheduled workshop kept its earlier confirmation';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.workshop_admin'),true);
  if not exists(select 1 from public.runa_workshop_attendance_for_admin(array[first_booking]) where eligible and not confirmed and present) then
    raise exception 'The earlier confirmation could not be distinguished from a rescheduled workshop';
  end if;
  if public.runa_set_workshop_attendance(first_booking,1,true) is distinct from 'confirmed' then
    raise exception 'A rescheduled workshop could not be confirmed again';
  end if;
end;
$rescheduled$;
reset role;

rollback;
select 'passed' as workshop_attendance_rollback,booking_mode from public.booking_security_settings where id=1;
