begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  ordinary_offer uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
  due_session uuid := gen_random_uuid();
  warning_session uuid := gen_random_uuid();
  monitoring_session uuid := gen_random_uuid();
  capacity_session uuid := gen_random_uuid();
  met_session uuid := gen_random_uuid();
  cancelled_session uuid := gen_random_uuid();
  unconfigured_session uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Zurich')::date;
  reference timestamp := today+time '00:30';
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.run_review_admin',admin_id::text,true);
  perform set_config('runa.run_review_member',member_id::text,true);
  perform set_config('runa.run_review_course',course_id::text,true);
  perform set_config('runa.run_review_unconfigured',unconfigured_session::text,true);
  perform set_config('runa.run_review_cancelled',cancelled_session::text,true);
  perform set_config('runa.run_review_warning',warning_session::text,true);

  insert into public.offers(id,category_id,title,slug,min_participants,max_participants,run_warning_days,run_decision_days) values
    (course_id,category_id,'Test Workshop','run-review-'||course_id,4,12,7,5),
    (ordinary_offer,category_id,'Bisheriges Angebot','run-review-'||ordinary_offer,1,12,null,null);

  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status,max_participants)
  select fixture.id,fixture.offer_id,(reference+make_interval(days=>fixture.days)) at time zone 'Europe/Zurich',
    (reference+make_interval(days=>fixture.days,hours=>2)) at time zone 'Europe/Zurich',fixture.status,fixture.capacity
  from (values
    (due_session,course_id,4,'scheduled',12),
    (warning_session,course_id,6,'scheduled',12),
    (monitoring_session,course_id,9,'scheduled',12),
    (capacity_session,course_id,10,'scheduled',3),
    (met_session,course_id,3,'scheduled',12),
    (cancelled_session,course_id,1,'cancelled',12),
    (unconfigured_session,ordinary_offer,2,'scheduled',12)
  ) fixture(id,offer_id,days,status,capacity);

  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,status,
      cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775620,course_id,due_session,'QA','Run','qa@example.invalid',2,0,'confirmed','none',0,false),
    (9223372036854775621,course_id,due_session,'QA','Run','qa@example.invalid',8,0,'confirmed','none',0,true),
    (9223372036854775622,course_id,due_session,'QA','Run','qa@example.invalid',3,0,'cancelled','none',0,false),
    (9223372036854775623,course_id,due_session,'QA','Run','qa@example.invalid',5,0,'pending','none',0,false),
    (9223372036854775624,course_id,due_session,'QA','Run','qa@example.invalid',6,0,'waitlisted','none',0,false),
    (9223372036854775625,course_id,met_session,'QA','Run','qa@example.invalid',4,0,'confirmed','none',0,false);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  course_id uuid := current_setting('runa.run_review_course')::uuid;
  warning_session uuid := current_setting('runa.run_review_warning')::uuid;
  today date := (now() at time zone 'Europe/Zurich')::date;
  phases text[];
begin
  if has_function_privilege('anon','public.runa_course_run_review(integer,integer)','EXECUTE') then
    raise exception 'Anonymous course review access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.run_review_member'),true);
  begin
    perform public.runa_course_run_review();
    raise exception 'A member can see the admin course review';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.run_review_admin'),true);
  if exists(select 1 from public.runa_course_run_review(0,100)
      where session_id in (current_setting('runa.run_review_unconfigured')::uuid,current_setting('runa.run_review_cancelled')::uuid)) then
    raise exception 'A cancelled or unconfigured session was included';
  end if;
  select array_agg(r.phase order by r.ordinality) into phases
  from public.runa_course_run_review(0,100) with ordinality r where r.offer_id=course_id;
  if phases is distinct from array['capacity_conflict','decision_due','warning','monitoring','minimum_met'] then
    raise exception 'Unexpected status or urgency order: %',phases;
  end if;
  if not exists(select 1 from public.runa_course_run_review(0,100) r where r.offer_id=course_id
      and r.phase='decision_due' and r.confirmed=2 and r.minimum=4 and r.capacity=12
      and r.decision_on=today-1 and r.warning_on=today-3) then
    raise exception 'Real confirmed places or Zurich calendar boundaries were wrong';
  end if;
  update public.offer_sessions set starts_at=starts_at+interval '5 days',ends_at=ends_at+interval '5 days'
    where id=warning_session;
  if not exists(select 1 from public.runa_course_run_review(0,100) r where r.session_id=warning_session and r.phase='monitoring') then
    raise exception 'Rescheduling did not update the decision dates';
  end if;
  begin
    update public.offers set run_warning_days=3,run_decision_days=7 where id=course_id;
    raise exception 'Invalid warning/decision order was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.offers set run_warning_days=null where id=course_id;
    raise exception 'An incomplete review setting was accepted';
  exception when check_violation then null;
  end;
  update public.offers set run_warning_days=null,run_decision_days=null where id=course_id;
  if exists(select 1 from public.runa_course_run_review(0,100) r where r.offer_id=course_id) then
    raise exception 'Disabled offer review was still visible';
  end if;
end;
$verify$;
select 'Course review role, confirmed places, Zurich dates, urgency, capacity, rescheduling and opt-out passed' as result;
rollback;
