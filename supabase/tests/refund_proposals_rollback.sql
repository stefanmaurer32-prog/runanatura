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
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.refund_proposal_admin',admin_id::text,true);
  perform set_config('runa.refund_proposal_member',member_id::text,true);
  perform set_config('runa.refund_proposal_session',session_id::text,true);
  insert into public.offers(id,category_id,title,slug) values (offer_id,category_id,'QA Rückzahlungsvorschlag','qa-refund-proposal-'||offer_id);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status)
    values (session_id,offer_id,now()+interval '2 days',now()+interval '2 days 2 hours','scheduled');
  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,currency,status,payment_status,
      payment_method,payment_reference,cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775540,offer_id,session_id,'QA','Proposal','qa@example.invalid',1,20,'CHF','confirmed','partially_refunded','stripe','QA_PRIVATE_PROVIDER','none',0,false),
    (9223372036854775541,offer_id,session_id,'QA','Proposal','qa@example.invalid',1,20,'CHF','confirmed','paid','cash',null,'none',0,false),
    (9223372036854775542,offer_id,session_id,'QA','Proposal','qa@example.invalid',1,20,'CHF','confirmed','paid','stripe',null,'none',0,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  session_id uuid := current_setting('runa.refund_proposal_session')::uuid;
  booking_id uuid;
  version text;
  result jsonb;
begin
  if has_table_privilege('authenticated','runa_booking_access.refund_proposals','INSERT')
     or has_function_privilege('anon','public.runa_read_refund_proposal(uuid,integer)','EXECUTE')
     or has_function_privilege('anon','public.runa_record_refund_proposal(uuid,integer,integer,text,text)','EXECUTE') then
    raise exception 'Refund proposals have unintended direct privileges';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.refund_proposal_member'),true);
  begin
    perform public.runa_read_refund_proposal(gen_random_uuid());
    raise exception 'Member read access to refund proposals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_record_refund_proposal(gen_random_uuid(),0,0,'prepared','');
    raise exception 'Member write access to refund proposals';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.refund_proposal_admin'),true);
  select id into strict booking_id from public.bookings where booking_number=9223372036854775540;
  if public.runa_record_refund_proposal(booking_id,0,0,'prepared','') is distinct from 'ineligible' then
    raise exception 'Proposal without a reconciled receipt accepted';
  end if;
  version := public.runa_read_refund_evidence(booking_id)->>'check_version';
  if public.runa_record_refund_evidence(booking_id,0,version,20,5,'Beleg geprüft',true) is distinct from 'saved' then
    raise exception 'Evidence fixture could not be recorded';
  end if;
  if public.runa_record_refund_proposal(booking_id,0,1,'prepared','Erster Entwurf') is distinct from 'saved'
     or public.runa_record_refund_proposal(booking_id,0,1,'prepared','Altes Formular') is distinct from 'changed'
     or public.runa_record_refund_proposal(booking_id,1,1,'prepared','Duplikat') is distinct from 'already_open'
     or public.runa_record_refund_proposal(booking_id,1,1,'confirmed','Zu früh') is distinct from 'course_not_cancelled' then
    raise exception 'Proposal concurrency or cancellation guard failed';
  end if;
  result := public.runa_read_refund_proposal(booking_id);
  if (result->>'available_amount')::numeric is distinct from 15::numeric
     or (result#>>'{history,0,amount}')::numeric is distinct from 15::numeric
     or result->>'processing_route' is distinct from 'provider_review'
     or result::text ~ 'QA_PRIVATE_PROVIDER|payment_reference|qa@example.invalid' then
    raise exception 'Incorrect derived amount, route or overly broad data projection';
  end if;

  update public.offer_sessions s set status='cancelled' where s.id=session_id;
  result := public.runa_read_refund_proposal(booking_id);
  if result->>'cancelled' is distinct from 'true' or result->>'stale' is distinct from 'true' or result->>'available_amount' is not null
     or public.runa_record_refund_proposal(booking_id,1,1,'confirmed','Veralteter Beleg') is distinct from 'ineligible' then
    raise exception 'Cancellation did not invalidate the pre-existing evidence';
  end if;
  version := public.runa_read_refund_evidence(booking_id)->>'check_version';
  if public.runa_record_refund_evidence(booking_id,1,version,20,5,'Aktueller Beleg',true) is distinct from 'saved'
     or public.runa_record_refund_proposal(booking_id,1,2,'confirmed','Altes Dokument') is distinct from 'changed'
     or public.runa_record_refund_proposal(booking_id,1,2,'prepared','Korrigierter Vorschlag') is distinct from 'saved'
     or public.runa_record_refund_proposal(booking_id,2,2,'confirmed','Intern bestätigt') is distinct from 'saved' then
    raise exception 'A current proposal could not be reviewed and confirmed';
  end if;
  result := public.runa_read_refund_proposal(booking_id,1);
  if result->>'state' is distinct from 'confirmed' or jsonb_array_length(result->'history')<>2
     or result#>>'{history,0,state}' is distinct from 'prepared' then
    raise exception 'Confirmation or paged proposal history was incorrect';
  end if;
  if public.runa_record_refund_proposal(booking_id,3,2,'withdrawn','Klären') is distinct from 'saved'
     or public.runa_record_refund_proposal(booking_id,4,2,'confirmed','Nach Rücknahme') is distinct from 'changed' then
    raise exception 'A withdrawn proposal could still be confirmed';
  end if;
  if not exists(select 1 from public.bookings b where b.id=booking_id and b.total_price=20 and b.payment_status='partially_refunded') then
    raise exception 'A proposal changed the payment data';
  end if;
  select id into strict booking_id from public.bookings where booking_number=9223372036854775541;
  if public.runa_read_refund_proposal(booking_id)->>'processing_route' is distinct from 'manual' then
    raise exception 'Cash payment was classified as a provider case';
  end if;
  select id into strict booking_id from public.bookings where booking_number=9223372036854775542;
  if public.runa_read_refund_proposal(booking_id) is not null then raise exception 'Test booking admitted'; end if;
end;
$verify$;
select 'Refund proposal roles, amount, revision, cancellation gate, history and isolation passed' as result;
rollback;
