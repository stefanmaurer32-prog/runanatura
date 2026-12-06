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
  entry jsonb;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'identity_reviewed';
  perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetischer freigegebener Bericht', 0);
  perform public.runa_approve_privacy_report(case_uuid, 1, identity_event);
  perform public.runa_issue_privacy_report_access(case_uuid, repeat('a', 64), repeat('b', 64));
  entry := public.runa_list_privacy_report_access(case_uuid)->0;
  if entry->>'status' is distinct from 'open' or entry ?| array['token_hash','code_hash','approved_body']
  then raise exception 'Incorrect status or private fields exposed'; end if;
  if not public.runa_revoke_privacy_report_access(case_uuid)
    or public.runa_revoke_privacy_report_access(case_uuid) then raise exception 'Wrong revoke outcome'; end if;
  if (public.runa_list_privacy_report_access(case_uuid)->0->>'status') is distinct from 'revoked'
  then raise exception 'Revocation not visible'; end if;
end;
$$;

set local role service_role;
do $$
begin
  if public.runa_redeem_privacy_report_access(repeat('a', 64), repeat('b', 64)) is not null
  then raise exception 'Revoked code still works'; end if;
end;
$$;
rollback;
