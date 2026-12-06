-- Run on a disposable database with the synthetic admin and member fixtures.
begin;
update public.profiles
set phone = '0000000001', city = 'Testort'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values
  ('access', 'Test', 'Profilprüfung', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account'),
  ('access', 'Test', 'Gastprofilprüfung', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
    null, 'known_email');
set local role authenticated;

do $$
declare
  target_id uuid;
  guest_id uuid;
  profile jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Profilprüfung';
  select id into strict guest_id from public.runa_privacy_cases where last_name = 'Gastprofilprüfung';
  profile := public.runa_privacy_access_profile(target_id);
  if profile->>'phone' is distinct from '0000000001' or profile->>'city' is distinct from 'Testort'
    or profile ? 'id' or profile ? 'email' then
    raise exception 'Expected only selected profile fields';
  end if;

  begin
    perform public.runa_privacy_access_profile(guest_id);
    raise exception 'A guest case matched a profile';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);
  begin
    perform public.runa_privacy_access_profile(target_id);
    raise exception 'Non-admin accessed profile data';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
