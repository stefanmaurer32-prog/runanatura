-- Run against the disposable schema with the synthetic admin and member fixtures.
begin;
insert into public.bookings (user_id, email, booking_number, participants, payment_reference)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'booked@example.invalid', 'A-001', 2, 'internal-test-reference'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'booked@example.invalid', 'A-002', 1, null),
  (null, 'booked@example.invalid', 'A-003', 1, null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Buchungsauskunft', 'booked@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Buchungsauskunft';
  items := public.runa_privacy_access_bookings(target_id);
  if jsonb_array_length(items) <> 1 or items->0->>'booking_number' is distinct from 'A-001'
    or items->0 ? 'payment_reference' then
    raise exception 'Expected only eligible data tied to the verified account';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_bookings(target_id);
    raise exception 'Booking data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
