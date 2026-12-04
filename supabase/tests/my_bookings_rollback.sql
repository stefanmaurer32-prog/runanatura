-- Run as the database owner. Test rows are discarded at the end.
begin;
do $fixtures$
declare
  v_member uuid;
  v_other uuid;
  v_session public.offer_sessions%rowtype;
begin
  select user_id into strict v_member from public.user_roles where role = 'member' limit 1;
  select user_id into strict v_other from public.user_roles where role in ('admin', 'superadmin') limit 1;
  select * into strict v_session from public.offer_sessions order by starts_at desc limit 1;

  perform set_config('runa.test_member', v_member::text, true);
  perform set_config('runa.test_other', v_other::text, true);
  insert into public.bookings (
    booking_number, offer_id, session_id, user_id, first_name, last_name, email,
    participants, unit_price, status, cancellation_policy, cancellation_notice_hours, is_test_booking,
    internal_notes
  )
  overriding system value
  values
    (9223372036854775790, v_session.offer_id, v_session.id, v_member, 'Test', 'Mitglied',
      'gleich@example.invalid', 2, 20, 'confirmed', 'none', 0, true, 'Intern'),
    (9223372036854775791, v_session.offer_id, v_session.id, v_member, 'Test', 'Mitglied',
      'gleich@example.invalid', 1, 20, 'waitlisted', 'none', 0, true, 'Intern'),
    (9223372036854775792, v_session.offer_id, v_session.id, v_other, 'Test', 'Anderes Konto',
      'gleich@example.invalid', 1, 20, 'cancelled', 'none', 0, true, 'Intern'),
    (9223372036854775793, v_session.offer_id, v_session.id, null, 'Test', 'Gastbuchung',
      'gleich@example.invalid', 1, 20, 'confirmed', 'none', 0, true, 'Intern');

  if has_function_privilege('anon', 'public.get_my_bookings(integer)', 'execute')
    or has_function_privilege('anon', 'runa_booking_access.get_owned_bookings(integer)', 'execute') then
    raise exception 'Anonymous access to bookings';
  end if;
end;
$fixtures$;

set local role authenticated;
do $test$
declare
  v_rows jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  if public.get_my_bookings() <> '[]'::jsonb then
    raise exception 'A user without a membership role received bookings';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.test_member'), true);
  v_rows := public.get_my_bookings();
  if not v_rows @> '[{"booking_number":"9223372036854775790","status":"confirmed","participants":2,"is_test_booking":true},
    {"booking_number":"9223372036854775791","status":"waitlisted"}]'::jsonb then
    raise exception 'Missing member booking status, places or test indicator';
  end if;
  if v_rows @> '[{"booking_number":"9223372036854775792"}]'::jsonb
    or v_rows @> '[{"booking_number":"9223372036854775793"}]'::jsonb
    or exists (select 1 from jsonb_array_elements(v_rows) as entry where entry ?| array['internal_notes', 'email', 'user_id']) then
    raise exception 'Out-of-scope booking or fields were returned';
  end if;

  if public.get_my_bookings(1)->0->>'booking_number' is distinct from v_rows->1->>'booking_number' then
    raise exception 'Pagination changed the booking order';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.test_other'), true);
  v_rows := public.get_my_bookings();
  if not v_rows @> '[{"booking_number":"9223372036854775792","status":"cancelled"}]'::jsonb
    or v_rows @> '[{"booking_number":"9223372036854775790"}]'::jsonb then
    raise exception 'Ownership filter failed for the second account';
  end if;
end;
$test$;
reset role;
rollback;
select 'passed' as my_bookings_rollback, booking_mode from public.booking_security_settings where id = 1;
