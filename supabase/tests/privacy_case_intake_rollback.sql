-- Run against a disposable database with the synthetic users in the test harness.
begin;

set local role authenticated;

select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);

do $$
begin
  if exists (select 1 from public.runa_privacy_cases) then raise exception 'Non-admin read'; end if;
  begin
    insert into public.runa_privacy_cases
      (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
    values ('access', 'Test', 'Person', 'test@example.invalid', 'email', date '2026-12-06', date '2027-01-05');
    raise exception 'Non-admin insert';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
declare
  case_uuid uuid;
  case_reference bigint;
begin
  insert into public.runa_privacy_cases
    (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
  values ('access', 'Test', 'Person', 'test@example.invalid', 'email', date '2026-12-06', date '2027-01-05')
  returning id, reference into case_uuid, case_reference;

  if case_reference < 1 or not exists (
    select 1 from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'intake' and actor_id = auth.uid() and status = 'received'
  ) then raise exception 'Missing intake audit'; end if;

  update public.runa_privacy_cases set status = 'in_review', due_on = date '2027-01-06' where id = case_uuid;
  update public.runa_privacy_cases set status = 'in_review' where id = case_uuid;
  if (select count(*) from public.runa_privacy_case_events where case_id = case_uuid) <> 2
     or not exists (
      select 1 from public.runa_privacy_case_events
      where case_id = case_uuid and status = 'in_review' and due_on = date '2027-01-06'
    ) then raise exception 'Missing or duplicate change audit'; end if;

  begin
    update public.runa_privacy_case_events set status = 'closed' where case_id = case_uuid;
    raise exception 'Audit update allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.runa_privacy_cases set due_on = date '2026-12-05' where id = case_uuid;
    raise exception 'Invalid deadline accepted';
  exception when check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);

do $$
begin
  if exists (select 1 from public.runa_privacy_cases)
     or exists (select 1 from public.runa_privacy_case_events)
  then raise exception 'Case visible without second factor'; end if;
  begin
    insert into public.runa_privacy_cases
      (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
    values ('access', 'Test', 'Person', 'test@example.invalid', 'email', date '2026-12-06', date '2027-01-05');
    raise exception 'Insert without second factor';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform id from public.runa_privacy_cases;
    raise exception 'Anonymous read allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
