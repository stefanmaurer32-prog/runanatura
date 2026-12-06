-- Run on a disposable database with the synthetic admin and member fixtures.
begin;
update auth.users set created_at = '2020-01-01T23:30:00Z'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.profiles where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Kontodatenprüfung', 'contact@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  result jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Kontodatenprüfung';
  result := public.runa_privacy_access_profile(target_id);
  if result->>'account_email' is distinct from 'member@example.invalid'
    or result->>'registered_on' is distinct from '2020-01-02'
    or result->>'first_name' is not null
    or result ? 'id' or result ? 'encrypted_password' then
    raise exception 'Expected only selected account fields even without a profile';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_profile(target_id);
    raise exception 'Account data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
