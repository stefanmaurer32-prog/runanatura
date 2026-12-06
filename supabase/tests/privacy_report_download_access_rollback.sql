-- Run against a disposable database with synthetic admin and member fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
select public.runa_submit_member_privacy_request('access', null);
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
declare
  case_uuid uuid;
  identity_event bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'identity_reviewed';
  perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetischer freigegebener Bericht', 0);
  perform public.runa_approve_privacy_report(case_uuid, 1, identity_event);
  perform public.runa_issue_privacy_report_access(case_uuid, repeat('a', 64), repeat('b', 64));
  perform public.runa_issue_privacy_report_access(case_uuid, repeat('c', 64), repeat('d', 64));
end;
$$;

set local role service_role;
do $$
declare
  result jsonb;
begin
  if public.runa_redeem_privacy_report_access(repeat('a', 64), repeat('b', 64)) is not null
    then raise exception 'Replaced link remained active'; end if;
  if public.runa_redeem_privacy_report_access(repeat('c', 64), repeat('e', 64)) is not null
    then raise exception 'Incorrect code accepted'; end if;
  result := public.runa_redeem_privacy_report_access(repeat('c', 64), repeat('d', 64));
  if result->>'body' is distinct from 'Synthetischer freigegebener Bericht'
    then raise exception 'Correct access failed'; end if;
  if public.runa_redeem_privacy_report_access(repeat('c', 64), repeat('d', 64)) is not null
    then raise exception 'One-time access reused'; end if;
end;
$$;

set local role authenticated;
do $$
declare
  case_uuid uuid;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  perform public.runa_issue_privacy_report_access(case_uuid, repeat('f', 64), repeat('b', 64));
  perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetisch geändert', 1);
end;
$$;

set local role service_role;
do $$
begin
  if public.runa_redeem_privacy_report_access(repeat('f', 64), repeat('b', 64)) is not null
    then raise exception 'Outdated report delivered'; end if;
end;
$$;
set local role authenticated;
do $$
declare
  case_uuid uuid;
  identity_event bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'identity_reviewed';
  perform public.runa_approve_privacy_report(case_uuid, 2, identity_event);
  perform public.runa_issue_privacy_report_access(case_uuid, repeat('1', 64), repeat('2', 64));
end;
$$;

set local role service_role;
do $$
begin
  for attempt in 1..5 loop
    perform public.runa_redeem_privacy_report_access(repeat('1', 64), repeat('b', 64));
  end loop;
  if public.runa_redeem_privacy_report_access(repeat('1', 64), repeat('2', 64)) is not null
    then raise exception 'Attempt limit bypassed'; end if;
end;
$$;

set local role authenticated;
select public.runa_issue_privacy_report_access(
  (select id from public.runa_privacy_cases where request_kind = 'access'),
  repeat('3', 64), repeat('4', 64));
reset role;
update runa_privacy_internal.report_download_access set expires_at = current_timestamp - interval '1 second'
where token_hash = repeat('3', 64);
set local role service_role;
do $$
begin
  if public.runa_redeem_privacy_report_access(repeat('3', 64), repeat('4', 64)) is not null
    then raise exception 'Expired access usable'; end if;
end;
$$;
rollback;
