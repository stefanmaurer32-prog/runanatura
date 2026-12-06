-- Run against a disposable database with synthetic users.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);

do $$
declare
  first_ref bigint;
  second_ref bigint;
begin
  first_ref := public.runa_request_own_account_closure();
  second_ref := public.runa_request_own_account_closure();
  if first_ref is null or first_ref is distinct from second_ref
  then raise exception 'Duplicate request or missing reference'; end if;
  if exists(select 1 from public.runa_privacy_cases)
  then raise exception 'Member read private cases'; end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
begin
  if (select count(*) from public.runa_privacy_cases where request_kind = 'account_closure'
      and intake_channel = 'account' and contact_email = 'member@example.invalid') <> 1
  then raise exception 'Expected one account closure case'; end if;
  if (select count(*) from public.runa_privacy_case_events where event_type = 'intake'
      and actor_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') <> 1
  then raise exception 'Missing intake event'; end if;
  begin
    perform public.runa_request_own_account_closure();
    raise exception 'Admin account allowed through member process';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform public.runa_request_own_account_closure();
    raise exception 'Anonymous intake allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
