-- Run against a disposable database with synthetic admin, member and legal-document fixtures.
begin;
insert into public.runa_registration_consents (user_id, email, terms_document_id, privacy_document_id, accepted_at, activated_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'registration@example.invalid',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '2020-01-01T23:30:00Z', null),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other@example.invalid',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '2020-01-01T23:30:00Z', null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Registrierungsnachweis', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Registrierungsnachweis';
  items := public.runa_privacy_access_registration(target_id, 0);
  if jsonb_array_length(items) <> 1 or items->0->>'email' is distinct from 'registration@example.invalid'
    or items->0->>'terms_version' is distinct from '2'
    or items->0->>'privacy_version' is distinct from '3'
    or items->0->>'activated_at' is not null
    or items->0 ? 'user_id' then
    raise exception 'Expected registration data tied to the account and original document versions';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_registration(target_id, 0);
    raise exception 'Registration data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
