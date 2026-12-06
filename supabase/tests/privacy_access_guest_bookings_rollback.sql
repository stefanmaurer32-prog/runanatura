-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.bookings (user_id, email, booking_number)
values
  (null, '  Guest@Example.invalid  ', 'G-001'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'guest@example.invalid', 'G-002'),
  (null, 'other@example.invalid', 'G-003');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, identity_method)
values
  ('access', 'Test', 'BekannteGastadresse', 'guest@example.invalid', 'phone', '2030-01-01', '2030-01-31', 'known_email'),
  ('access', 'Test', 'ManuellePrüfung', 'guest@example.invalid', 'phone', '2030-01-01', '2030-01-31', 'manual');

set local role authenticated;
do $$
declare
  target_id uuid;
  manual_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'BekannteGastadresse';
  select id into strict manual_id from public.runa_privacy_cases where last_name = 'ManuellePrüfung';
  items := public.runa_privacy_access_bookings(target_id, 0);
  if jsonb_array_length(items) <> 1 or items->0->>'booking_number' is distinct from 'G-001' then
    raise exception 'Expected only an unlinked booking with the confirmed email';
  end if;
  begin
    perform public.runa_privacy_access_bookings(manual_id, 0);
    raise exception 'Manual identity review must not authorize matching by email';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
rollback;
