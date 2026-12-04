begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  offer_id uuid := gen_random_uuid();
  source_id uuid := gen_random_uuid();
  option_id uuid := gen_random_uuid();
  full_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false),
    (other_id,other_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member'),(other_id,'member');
  perform set_config('runa.move_admin',admin_id::text,true);
  perform set_config('runa.move_member',member_id::text,true);
  perform set_config('runa.move_other',other_id::text,true);
  perform set_config('runa.move_source',source_id::text,true);
  perform set_config('runa.move_option',option_id::text,true);
  perform set_config('runa.move_full',full_id::text,true);
  insert into public.offers(id,category_id,title,slug,min_participants,max_participants) values
    (offer_id,category_id,'QA Terminwechsel','qa-move-'||offer_id,1,20);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status,max_participants,booking_closes_at)
    values (source_id,offer_id,now()+interval '7 days',now()+interval '7 days 2 hours','scheduled',12,now()+interval '6 days'),
      (option_id,offer_id,now()+interval '10 days',now()+interval '10 days 2 hours','scheduled',3,null),
      (full_id,offer_id,now()+interval '12 days',now()+interval '12 days 2 hours','scheduled',1,null);
  insert into public.bookings
    (booking_number,offer_id,session_id,user_id,first_name,last_name,email,participants,unit_price,currency,status,payment_status,
      payment_method,cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775520,offer_id,source_id,member_id,'QA','Member','qa-move@example.invalid',2,30,'CHF','confirmed','paid','stripe','none',0,false),
    (9223372036854775521,offer_id,source_id,null,'QA','Guest','qa-guest@example.invalid',1,30,'CHF','confirmed','paid','cash','none',0,false),
    (9223372036854775522,offer_id,source_id,other_id,'QA','Test','qa-test@example.invalid',1,30,'CHF','confirmed','paid','cash','none',0,true),
    (9223372036854775523,offer_id,option_id,null,'QA','Booked','qa-option@example.invalid',1,30,'CHF','confirmed','paid','cash','none',0,false),
    (9223372036854775524,offer_id,full_id,null,'QA','Full','qa-full@example.invalid',1,30,'CHF','confirmed','paid','cash','none',0,false);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  source_id uuid := current_setting('runa.move_source')::uuid;
  option_id uuid := current_setting('runa.move_option')::uuid;
  full_id uuid := current_setting('runa.move_full')::uuid;
  version timestamptz;
  start_at timestamptz;
  response_id uuid;
  result jsonb;
begin
  if has_table_privilege('authenticated','runa_booking_access.session_change_responses','SELECT')
     or has_function_privilege('anon','public.runa_read_member_session_changes(uuid)','EXECUTE') then
    raise exception 'Unauthorised direct access to session changes';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.move_admin'),true);
  select s.updated_at,s.starts_at into version,start_at from public.offer_sessions s where s.id=source_id;
  if public.runa_apply_session_change(source_id,version-interval '1 hour',start_at+interval '1 day') is distinct from 'changed'
     or public.runa_apply_session_change(source_id,version,start_at+interval '3 days') is distinct from 'conflict' then
    raise exception 'Stale or conflicting scheduling input accepted';
  end if;
  if public.runa_apply_session_change(source_id,version,start_at+interval '1 day') is distinct from 'saved' then
    raise exception 'Session could not be rescheduled';
  end if;
  if not exists(select 1 from public.offer_sessions s where s.id=source_id and s.starts_at=start_at+interval '1 day'
      and s.ends_at=s.starts_at+interval '2 hours' and s.booking_closes_at=start_at) then
    raise exception 'Duration or relative booking window was incorrect';
  end if;
  result := public.runa_read_admin_session_change(source_id);
  response_id := (result#>>'{responses,0,id}')::uuid;
  if jsonb_array_length(result->'responses')<>2 or result#>>'{responses,0,booking_number}' is distinct from '9223372036854775520'
     or result#>>'{responses,0,email}' is not null
     or public.runa_read_admin_session_change(source_id,response_id)#>>'{responses,0,email}' is distinct from 'qa-move@example.invalid' then
    raise exception 'Unexpected confirmed/guest roster or preview scope';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.move_other'),true);
  if public.runa_read_member_session_changes(response_id) is distinct from '[]'::jsonb
     or public.runa_write_session_change_response(response_id,0,'accept') is distinct from 'ineligible' then
    raise exception 'Another customer had access to this response';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.move_member'),true);
  begin
    perform public.runa_apply_session_change(source_id,version,start_at+interval '5 days');
    raise exception 'A member could move the course itself';
  exception when insufficient_privilege then null;
  end;
  result := public.runa_read_member_session_changes(response_id)->0;
  if (result->>'id')::uuid is distinct from response_id or jsonb_array_length(result->'options')<>1
     or (result#>>'{options,0,id}')::uuid is distinct from option_id then
    raise exception 'Available alternatives were not filtered to sufficient capacity';
  end if;
  if public.runa_write_session_change_response(response_id,0,'alternative',full_id) is distinct from 'option_unavailable'
     or public.runa_write_session_change_response(response_id,0,'accept') is distinct from 'accepted'
     or public.runa_write_session_change_response(response_id,0,'alternative',option_id) is distinct from 'changed'
     or public.runa_write_session_change_response(response_id,1,'alternative',option_id) is distinct from 'requested' then
    raise exception 'A customer response or stale response guard failed';
  end if;
  begin
    perform public.runa_write_session_change_response(response_id,2,'transfer');
    raise exception 'A customer could bypass administrative transfer review';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.move_admin'),true);
  update public.offer_sessions s set max_participants=2 where s.id=option_id;
  if public.runa_write_session_change_response(response_id,2,'transfer') is distinct from 'option_unavailable' then
    raise exception 'The transfer overbooked the destination course';
  end if;
  update public.offer_sessions s set max_participants=3 where s.id=option_id;
  if public.runa_write_session_change_response(response_id,2,'transfer') is distinct from 'transferred' then
    raise exception 'Transfer was not accepted after capacity was restored';
  end if;
  if public.runa_write_session_change_response(response_id,2,'transfer') is distinct from 'changed' then
    raise exception 'Duplicate transfer accepted';
  end if;
  if not exists(select 1 from public.bookings b where b.booking_number=9223372036854775520 and b.session_id=option_id
        and b.total_price=60 and b.payment_status='paid' and b.payment_method='stripe') then
    raise exception 'Transfer did not preserve payment';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.move_member'),true);
  result := public.runa_read_member_session_changes(response_id)->0;
  if result->>'state' is distinct from 'transferred' or result->>'can_respond' is distinct from 'false' then
    raise exception 'A customer could not see the confirmed transfer';
  end if;
end;
$verify$;
select 'Session change scope, membership, scheduling, stale form, capacity and preserved payment passed' as result;
rollback;
