-- Run against a disposable database with the synthetic admin and member fixtures.
begin;
insert into public.runa_membership_packages (id, name)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Testpaket');
insert into public.runa_membership_assignments (package_id, user_id, email, starts_at, expires_at, revoked_at)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'member@example.invalid', '2020-01-01T23:30:00Z', '2020-02-01T00:00:00Z', '2020-01-24T23:30:00Z'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'other@example.invalid', '2020-01-01T23:30:00Z', null, null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Mitgliedschaftsauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Mitgliedschaftsauskunft';
  items := public.runa_privacy_access_memberships(target_id);
  if jsonb_array_length(items) <> 1 or items->0->>'package_name' is distinct from 'Testpaket'
    or items->0->>'email' is distinct from 'member@example.invalid'
    or items->0->>'starts_on' is distinct from '2020-01-02'
    or items->0->>'revoked_on' is distinct from '2020-01-25'
    or items->0 ? 'price_rappen' then
    raise exception 'Expected only the linked membership and its recorded dates';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_memberships(target_id);
    raise exception 'Memberships accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
