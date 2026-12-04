begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  offer_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.offers(id,category_id,title,slug,min_participants,max_participants,waitlist_enabled)
    values(offer_id,category_id,'QA Warteliste','qa-warteliste-'||offer_id,1,6,true);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,max_participants,status)
    values(session_id,offer_id,now()+interval '12 hours',now()+interval '14 hours',6,'scheduled');
  insert into public.bookings(booking_number,offer_id,session_id,first_name,last_name,email,participants,
    unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking,created_at,reservation_expires_at)
    overriding system value values
    (9223372036854775290,offer_id,session_id,'QA','Confirm','qa@example.invalid',2,0,'confirmed','none',0,false,now()-interval '7 hours',null),
    (9223372036854775291,offer_id,session_id,'QA','Reserved','qa@example.invalid',1,0,'pending','none',0,false,now()-interval '6 hours',now()+interval '1 hour'),
    (9223372036854775292,offer_id,session_id,'QA','Pending','qa@example.invalid',1,0,'pending','none',0,false,now()-interval '5 hours',now()+interval '1 hour'),
    (9223372036854775293,offer_id,session_id,'QA','Expired','qa@example.invalid',1,0,'pending','none',0,false,now()-interval '4 hours',now()-interval '1 hour'),
    (9223372036854775294,offer_id,session_id,'QA','Waiting test','qa@example.invalid',1,0,'waitlisted','none',0,true,now()-interval '3 hours',null),
    (9223372036854775295,offer_id,session_id,'QA','Large group','qa@example.invalid',3,0,'waitlisted','none',0,false,now()-interval '2 hours',null),
    (9223372036854775296,offer_id,session_id,'QA','Small group','qa@example.invalid',2,0,'waitlisted','none',0,false,now()-interval '1 hour',null);
  perform set_config('runa.waitlist_admin',admin_id::text,true);
  perform set_config('runa.waitlist_member',member_id::text,true);
  perform set_config('runa.waitlist_offer',offer_id::text,true);
  perform set_config('runa.waitlist_session',session_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  offer uuid := current_setting('runa.waitlist_offer')::uuid;
  session_id_value uuid := current_setting('runa.waitlist_session')::uuid;
  preview jsonb;
begin
  if has_function_privilege('anon','public.runa_waitlist_session_preview(uuid)','EXECUTE')
     or has_table_privilege('anon','public.runa_waitlist_settings','SELECT')
     or has_column_privilege('authenticated','public.runa_waitlist_settings','offer_id','UPDATE') then
    raise exception 'Unexpected table or function grants';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.waitlist_member'),true);
  begin
    perform public.runa_waitlist_session_preview(session_id_value);
    raise exception 'A member read the private preview';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.runa_waitlist_settings (offer_id) values (offer);
    raise exception 'A member wrote waitlist settings';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.waitlist_admin'),true);
  preview := public.runa_waitlist_session_preview(session_id_value);
  if preview->>'result_code' is distinct from 'group_too_large' or preview->>'free_places' is distinct from '2'
     or preview->>'waiting_count' is distinct from '2' or preview#>>'{candidate,booking_number}' is distinct from '9223372036854775295' then
    raise exception 'Default arrival order, real capacity or test exclusion incorrect: %',preview;
  end if;
  begin
    insert into public.runa_waitlist_settings (offer_id,hold_hours,reminder_hours) values (offer,12,12);
    raise exception 'Invalid reminder passed validation';
  exception when check_violation then null;
  end;
  insert into public.runa_waitlist_settings (offer_id,allocation_mode,queue_order,hold_hours,reminder_hours,pass_on_expiry)
    values (offer,'automatic','first_fitting',24,2,true);
  preview := public.runa_waitlist_session_preview(session_id_value);
  if preview->>'result_code' is distinct from 'ready' or preview#>>'{candidate,booking_number}' is distinct from '9223372036854775296'
     or preview->>'allocation_mode' is distinct from 'automatic'
     or (preview->>'simulated_expiry')::timestamptz is distinct from (preview->>'starts_at')::timestamptz
     or (preview->>'reminder_at')::timestamptz is distinct from (preview->>'starts_at')::timestamptz - interval '2 hours' then
    raise exception 'First fitting candidate or shortened hold did not reflect the settings: %',preview;
  end if;
  if (select count(*) from public.bookings where session_id=session_id_value and status='waitlisted')<>3 then
    raise exception 'Preview changed the booking records';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.waitlist_member'),true);
  if exists (select 1 from public.runa_waitlist_settings where offer_id=offer) then
    raise exception 'Member read waitlist settings';
  end if;
end;
$verify$;
select 'Waitlist preview capacity, ordering, privacy and planned timings passed' as result;
rollback;
