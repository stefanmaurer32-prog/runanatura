-- Run on a disposable database with the synthetic inventory fixtures.
begin;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values
  ('access', 'Test', 'Konto', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account'),
  ('access', 'Test', 'Gast', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
    null, 'known_email'),
  ('access', 'Test', 'Ungeprüft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
    null, null);

set local role authenticated;
do $$
declare
  account_case uuid;
  guest_case uuid;
  unverified_case uuid;
  inventory jsonb;
begin
  select id into strict account_case from public.runa_privacy_cases where last_name = 'Konto';
  select id into strict guest_case from public.runa_privacy_cases where last_name = 'Gast';
  select id into strict unverified_case from public.runa_privacy_cases where last_name = 'Ungeprüft';

  inventory := public.runa_privacy_access_inventory(account_case);
  if (inventory->>'profiles')::int is distinct from 1
    or (inventory->>'possible_email_bookings')::int is distinct from 1 then
    raise exception 'Expected account inventory and an unlinked booking';
  end if;
  inventory := public.runa_privacy_access_inventory(guest_case);
  if (inventory->>'profiles')::int is distinct from 0
    or (inventory->>'orders')::int is distinct from 0
    or (inventory->>'possible_email_bookings')::int is distinct from 1
    or (inventory->>'possible_email_orders')::int is distinct from 1 then
    raise exception 'Expected only unlinked email matches for the guest';
  end if;
  begin
    perform public.runa_privacy_access_inventory(unverified_case);
    raise exception 'Unverified case was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_inventory(account_case);
    raise exception 'Two-factor check was bypassed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
