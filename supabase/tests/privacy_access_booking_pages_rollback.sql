-- Run against the disposable schema with the synthetic admin and member fixtures.
begin;
insert into public.bookings (user_id, email, booking_number)
select 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'booked@example.invalid',
  'A-' || lpad(n::text, 3, '0')
from generate_series(1, 27) n;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Buchungsseiten', 'booked@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  page jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Buchungsseiten';
  page := public.runa_privacy_access_bookings(target_id);
  if jsonb_array_length(page) <> 25 or page->0->>'booking_number' is distinct from 'A-027'
    or page->24->>'booking_number' is distinct from 'A-003' then
    raise exception 'Unexpected first page';
  end if;
  page := public.runa_privacy_access_bookings(target_id, 25);
  if jsonb_array_length(page) <> 2 or page->0->>'booking_number' is distinct from 'A-002'
    or page->1->>'booking_number' is distinct from 'A-001' then
    raise exception 'Unexpected second page';
  end if;
  if jsonb_array_length(public.runa_privacy_access_bookings(target_id, 50)) <> 0 then
    raise exception 'Expected an empty third page';
  end if;
  begin
    perform public.runa_privacy_access_bookings(target_id, 3);
    raise exception 'Invalid offset accepted';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_bookings(target_id, 25);
    raise exception 'Second page accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
