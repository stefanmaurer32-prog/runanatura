-- Run against a disposable database with the synthetic admin fixture.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
declare
  case_uuid uuid;
begin
  insert into public.runa_privacy_cases
    (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
  values ('access', 'Test', 'Person', 'test@example.invalid', 'email', date '2026-12-06', date '2027-01-05')
  returning id into case_uuid;

  if exists (select 1 from public.runa_privacy_cases where id = case_uuid and identity_method is not null)
  then raise exception 'New case is already verified'; end if;

  begin
    update public.runa_privacy_cases set identity_method = 'unrecognized' where id = case_uuid;
    raise exception 'Unknown identity method accepted';
  exception when check_violation then null;
  end;

  update public.runa_privacy_cases set identity_method = 'known_email' where id = case_uuid;
  update public.runa_privacy_cases set identity_method = 'known_email' where id = case_uuid;
  update public.runa_privacy_cases set identity_method = null where id = case_uuid;

  if (select array_agg(coalesce(identity_method, '') order by id)
      from public.runa_privacy_case_events
      where case_id = case_uuid and event_type = 'identity_reviewed' and actor_id = auth.uid())
      is distinct from array['known_email', '']::text[]
  then raise exception 'Wrong identity review history'; end if;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  update public.runa_privacy_cases set identity_method = 'manual' where id = case_uuid;
  if found then raise exception 'Review changed without second factor'; end if;

  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);
  update public.runa_privacy_cases set identity_method = 'manual' where id = case_uuid;
  if found then raise exception 'Review changed by non-admin'; end if;
end;
$$;

rollback;
