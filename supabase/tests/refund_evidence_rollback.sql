begin;

do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.refund_evidence_admin',admin_id::text,true);
  perform set_config('runa.refund_evidence_member',member_id::text,true);
  insert into public.offers(id,category_id,title,slug) values (course_id,category_id,'QA Belegabgleich','qa-refund-'||course_id);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,status)
    values (session_id,course_id,now()+interval '2 days',now()+interval '2 days 2 hours','scheduled');
  insert into public.bookings
    (booking_number,offer_id,session_id,first_name,last_name,email,participants,unit_price,currency,status,payment_status,
      payment_method,payment_reference,cancellation_policy,cancellation_notice_hours,is_test_booking)
  overriding system value
  values
    (9223372036854775550,course_id,session_id,'QA','Evidence','qa@example.invalid',2,30,'CHF','confirmed','paid','stripe','QA_REFERENCE','none',0,false),
    (9223372036854775551,course_id,session_id,'QA','Evidence','qa@example.invalid',1,20,'CHF','confirmed','partially_refunded','twint',null,'none',0,false),
    (9223372036854775552,course_id,session_id,'QA','Evidence','qa@example.invalid',1,20,'CHF','pending','pending','invoice',null,'none',0,false),
    (9223372036854775553,course_id,session_id,'QA','Evidence','qa@example.invalid',1,20,'CHF','confirmed','paid','stripe',null,'none',0,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  current_id uuid;
  version text;
  result jsonb;
begin
  if has_table_privilege('authenticated','runa_booking_access.refund_evidence','SELECT')
     or has_function_privilege('anon','public.runa_read_refund_evidence(uuid)','EXECUTE') then
    raise exception 'Refund evidence is exposed';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.refund_evidence_member'),true);
  begin
    perform public.runa_read_refund_evidence(gen_random_uuid());
    raise exception 'A member can read private evidence';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_record_refund_evidence(gen_random_uuid(),0,repeat('a',32),60,0,'',true);
    raise exception 'A member can record private evidence';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.refund_evidence_admin'),true);
  select id into strict current_id from public.bookings where booking_number=9223372036854775550;
  result := public.runa_read_refund_evidence(current_id);
  version := result->>'check_version';
  if result::text ~ 'QA_REFERENCE|qa@example.invalid|payment_reference' or result->>'revision' is distinct from '0' then
    raise exception 'Excessive evidence fields or unexpected revision';
  end if;
  if public.runa_record_refund_evidence(current_id,0,version,60,70,'',true) is distinct from 'invalid'
     or public.runa_record_refund_evidence(current_id,0,version,60,0,'',false) is distinct from 'invalid'
     or public.runa_record_refund_evidence(current_id,0,version,60.001,0,'',true) is distinct from 'invalid' then
    raise exception 'An invalid or unattested amount was accepted';
  end if;
  if public.runa_record_refund_evidence(current_id,0,version,60,0,'Originalbeleg',true) is distinct from 'saved' then
    raise exception 'A matched payment could not be saved';
  end if;
  result := public.runa_read_refund_evidence(current_id);
  if (result#>>'{review,remaining}')::numeric is distinct from 60::numeric
     or public.runa_record_refund_evidence(current_id,0,version,60,0,'duplicate',true) is distinct from 'changed' then
    raise exception 'Incorrect initial balance or a stale revision was accepted';
  end if;
  if public.runa_record_refund_evidence(current_id,1,version,50,0,'Abweichender Beleg',true) is distinct from 'saved' then
    raise exception 'A discrepancy could not be documented';
  end if;
  result := public.runa_read_refund_evidence(current_id);
  if result#>>'{review,remaining}' is not null or result#>>'{review,note}' is distinct from 'Abweichender Beleg'
     or not exists(select 1 from public.bookings b where b.id=current_id and b.payment_status='paid' and b.total_price=60) then
    raise exception 'A discrepancy produced an available balance or changed accounting data';
  end if;

  select id into strict current_id from public.bookings where booking_number=9223372036854775551;
  version := public.runa_read_refund_evidence(current_id)->>'check_version';
  if public.runa_record_refund_evidence(current_id,0,version,20,5,'Teilbetrag',true) is distinct from 'saved' then
    raise exception 'Partial refund evidence could not be saved';
  end if;
  result := public.runa_read_refund_evidence(current_id);
  if (result#>>'{review,remaining}')::numeric is distinct from 15::numeric then raise exception 'Incorrect remainder after a partial refund'; end if;
  select id into strict current_id from public.bookings where booking_number=9223372036854775552;
  version := public.runa_read_refund_evidence(current_id)->>'check_version';
  if public.runa_record_refund_evidence(current_id,0,version,20,0,'',true) is distinct from 'ineligible' then
    raise exception 'A pending payment was eligible';
  end if;
  select id into strict current_id from public.bookings where booking_number=9223372036854775553;
  if public.runa_read_refund_evidence(current_id) is not null then raise exception 'A test booking was included'; end if;
end;
$verify$;

reset role;
update public.bookings set payment_status='refunded' where booking_number=9223372036854775551;
set local role authenticated;
do $stale$
declare result jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.refund_evidence_admin'),true);
  result := public.runa_read_refund_evidence((select id from public.bookings where booking_number=9223372036854775551));
  if result#>>'{review,stale}' is distinct from 'true' or result#>>'{review,currency}' is distinct from 'CHF'
     or result#>>'{review,remaining}' is not null then
    raise exception 'Changed payment data must invalidate the prior evidence while preserving its original currency';
  end if;
end;
$stale$;
select 'Refund evidence scopes, amounts, discrepancies, actuality and unchanged payment records passed' as result;
rollback;
