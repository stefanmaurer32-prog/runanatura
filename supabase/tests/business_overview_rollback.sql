-- All fixture rows and temporary role settings are rolled back.
begin;
select set_config('runa.overview_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true);

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('runa.overview_admin'),true);
select set_config('runa.overview_baseline',public.runa_business_overview(3)::text,true);
reset role;

do $fixtures$
declare
  first_now timestamptz := date_trunc('month',now() at time zone 'Europe/Zurich') at time zone 'Europe/Zurich';
  admin_id uuid := current_setting('runa.overview_admin')::uuid;
  buyer uuid := gen_random_uuid();
  expired uuid := gen_random_uuid();
  first_package uuid := gen_random_uuid();
  second_package uuid := gen_random_uuid();
  offer uuid;
  session uuid := gen_random_uuid();
begin
  select id into strict offer from public.offers limit 1;
  perform set_config('runa.overview_member',buyer::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (buyer,'runa-bi-buyer@example.invalid',now(),false),
    (expired,'runa-bi-expired@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (buyer,'member'),(expired,'member');
  insert into public.runa_membership_packages(id,name,billing_period) values
    (first_package,'Testmitgliedschaft BI A','monat'),(second_package,'Testmitgliedschaft BI B','monat');
  insert into public.runa_membership_assignments(package_id,user_id,email,starts_at,expires_at,revoked_at) values
    (first_package,buyer,'runa-bi-buyer@example.invalid',now()-interval '1 day',null,null),
    (second_package,buyer,'runa-bi-buyer@example.invalid',now()-interval '1 day',now()+interval '1 day',null),
    (first_package,expired,'runa-bi-expired@example.invalid',now()-interval '2 days',now()-interval '1 day',null),
    (second_package,expired,'runa-bi-expired@example.invalid',now()+interval '1 day',null,null),
    (first_package,admin_id,'runa-bi-admin@example.invalid',now()-interval '1 day',null,null)
    on conflict do nothing;

  insert into public.runa_digital_orders
    (id,user_id,customer_email,item_kind,item_id,item_title,price_rappen,state,requested_at,resolved_at,payment_reference)
  values
    (gen_random_uuid(),buyer,'runa-bi-buyer@example.invalid','course','fixture-current','Testkurs',2450,'completed',first_now-interval '1 second',first_now,'TEST-AT-GRENZE'),
    (gen_random_uuid(),buyer,'runa-bi-buyer@example.invalid','course','fixture-previous','Testkurs vorher',5100,'completed',first_now-interval '2 seconds',first_now-interval '1 second','TEST-VOR-GRENZE'),
    (gen_random_uuid(),buyer,'runa-bi-buyer@example.invalid','course','fixture-open','Testkurs offen',7900,'requested',first_now,null,null),
    (gen_random_uuid(),buyer,'runa-bi-buyer@example.invalid','course','fixture-cancelled','Testkurs storniert',6800,'cancelled',first_now,first_now,null);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status) values
    (session,offer,now()+interval '2 days',now()+interval '2 days 1 hour','scheduled');
  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking,created_at)
  overriding system value
  values
    (9223372036854775780,offer,session,'Test','BI','runa-bi-buyer@example.invalid',2,97,'confirmed','none',0,false,first_now),
    (9223372036854775781,offer,session,'Test','BI','runa-bi-buyer@example.invalid',1,99,'confirmed','none',0,true,first_now),
    (9223372036854775782,offer,session,'Test','BI','runa-bi-buyer@example.invalid',1,67,'cancelled','none',0,false,first_now-interval '1 second');
  insert into public.runa_ai_hub_runs(workspace,provider_id,provider,model,ms,success,created_at) values
    ('runa-natura',gen_random_uuid(),'Testanbieter','Testmodell',12,true,first_now),
    ('runa-natura',gen_random_uuid(),'Testanbieter','Testmodell',12,false,first_now);
end;
$fixtures$;

set local role authenticated;
do $tests$
declare
  before jsonb := current_setting('runa.overview_baseline')::jsonb;
  overview jsonb;
  this_month jsonb;
  past_month jsonb;
  prev_this jsonb := before->'months'->2;
  prev_past jsonb := before->'months'->1;
begin
  if has_function_privilege('anon','public.runa_business_overview(integer)','EXECUTE')
    or has_function_privilege('anon','runa_member_access.business_overview(integer)','EXECUTE') then
    raise exception 'Anonymous analytics access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.overview_member'),true);
  begin
    perform public.runa_business_overview(3);
    raise exception 'A member received business aggregates';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.overview_admin'),true);
  begin
    perform public.runa_business_overview(7);
    raise exception 'Unsupported report period accepted';
  exception when invalid_parameter_value then null;
  end;

  overview := public.runa_business_overview(3);
  this_month := overview->'months'->2;
  past_month := overview->'months'->1;
  if jsonb_array_length(overview->'months') <> 3 or jsonb_array_length(public.runa_business_overview()->'months') <> 6
    or jsonb_array_length(public.runa_business_overview(12)->'months') <> 12 then raise exception 'Period lengths are invalid'; end if;
  if (this_month->>'month')::date <> date_trunc('month',now() at time zone 'Europe/Zurich')::date then
    raise exception 'Business month is not aligned with Zurich'; end if;
  if (this_month->>'confirmed_rappen')::bigint <> (prev_this->>'confirmed_rappen')::bigint+2450
    or (past_month->>'confirmed_rappen')::bigint <> (prev_past->>'confirmed_rappen')::bigint+5100
    or (this_month->>'confirmed_orders')::integer <> (prev_this->>'confirmed_orders')::integer+1
    or (this_month->>'order_requests')::integer <> (prev_this->>'order_requests')::integer+2
    or (past_month->>'order_requests')::integer <> (prev_past->>'order_requests')::integer+2
    or (overview->>'open_orders')::integer <> (before->>'open_orders')::integer+1 then
    raise exception 'Confirmed monetary and requested order aggregates are wrong'; end if;
  if (this_month->>'received_bookings')::integer <> (prev_this->>'received_bookings')::integer+1
    or (past_month->>'received_bookings')::integer <> (prev_past->>'received_bookings')::integer+1
    or (overview->>'upcoming_sessions')::integer <> (before->>'upcoming_sessions')::integer+1
    or (overview->>'upcoming_bookings')::integer <> (before->>'upcoming_bookings')::integer+1 then
    raise exception 'Booking period or test-booking filtering failed'; end if;
  if (overview->>'member_accounts')::integer <> (before->>'member_accounts')::integer+2
    or (overview->>'package_members')::integer <> (before->>'package_members')::integer+1 then
    raise exception 'Members, duplicate assignments or expiry were counted incorrectly'; end if;
  if (this_month->>'model_calls')::integer <> (prev_this->>'model_calls')::integer+2
    or (overview->>'failed_model_calls')::integer <> (before->>'failed_model_calls')::integer+1 then
    raise exception 'Model calls failed to aggregate'; end if;
  if overview::text like '%runa-bi-%' or overview::text like '%TEST-AT-GRENZE%' then
    raise exception 'Personal or payment details leaked through the aggregate'; end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as business_overview_rollback,booking_mode from public.booking_security_settings where id=1;
