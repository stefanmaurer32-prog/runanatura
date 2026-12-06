-- Run against a disposable schema with the synthetic admin and member fixtures.
begin;
insert into public.runa_digital_orders
  (user_id, customer_email, item_title, item_kind, price_rappen, billing_period, state, requested_at, payment_reference)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'match@example.invalid', 'Test Lerninhalt', 'course', 1500, null, 'completed',
    '2020-01-01T23:30:00Z', 'internal-test-reference'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'match@example.invalid', 'Fremder Lerninhalt', 'course', 2000, null, 'requested',
    '2020-01-02T23:30:00Z', null),
  (null, 'match@example.invalid', 'Unverknüpfter Lerninhalt', 'course', 2000, null, 'requested',
    '2020-01-03T23:30:00Z', null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Bestellauskunft', 'match@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Bestellauskunft';
  items := public.runa_privacy_access_orders(target_id);
  if jsonb_array_length(items) <> 1
    or items->0->>'item_title' is distinct from 'Test Lerninhalt'
    or items->0->>'requested_on' is distinct from '2020-01-02'
    or items->0 ? 'payment_reference' then
    raise exception 'Expected the linked order and its approved fields only';
  end if;
  if jsonb_array_length(public.runa_privacy_access_orders(target_id, 25)) <> 0 then
    raise exception 'Second page should be empty';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_orders(target_id);
    raise exception 'Orders accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
