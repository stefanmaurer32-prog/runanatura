-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_digital_orders
  (user_id, customer_email, item_title, item_kind, price_rappen, billing_period, state, requested_at, payment_reference)
values
  (null, '  Guest@Example.invalid  ', 'Gastbestellung', 'course', 1500, null, 'completed',
    '2020-01-01T23:30:00Z', 'internal-test-reference'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'guest@example.invalid', 'Kontobestellung', 'course', 2000, null, 'requested',
    '2020-01-02T23:30:00Z', null),
  (null, 'other@example.invalid', 'Fremde Bestellung', 'course', 2000, null, 'requested',
    '2020-01-03T23:30:00Z', null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, identity_method)
values
  ('access', 'Test', 'Gastbestellung', 'guest@example.invalid', 'phone', '2030-01-01', '2030-01-31', 'known_email'),
  ('access', 'Test', 'GastbestellungManuell', 'guest@example.invalid', 'phone', '2030-01-01', '2030-01-31', 'manual');

set local role authenticated;
do $$
declare
  target_id uuid;
  manual_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Gastbestellung';
  select id into strict manual_id from public.runa_privacy_cases where last_name = 'GastbestellungManuell';
  items := public.runa_privacy_access_orders(target_id, 0);
  if jsonb_array_length(items) <> 1 or items->0->>'item_title' is distinct from 'Gastbestellung'
    or items->0 ? 'payment_reference' then
    raise exception 'Expected only the unlinked order with a known email';
  end if;
  begin
    perform public.runa_privacy_access_orders(manual_id, 0);
    raise exception 'Manual identity review must not authorize matching by email';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
rollback;
