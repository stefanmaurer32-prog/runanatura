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
  result jsonb;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'identity_reviewed';
  perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetischer freigegebener Bericht', 0);
  if public.runa_approved_privacy_report_for_print(case_uuid) is not null
    then raise exception 'Unapproved report returned'; end if;
  perform public.runa_approve_privacy_report(case_uuid, 1, identity_event);

  result := public.runa_approved_privacy_report_for_print(case_uuid);
  if result->>'body' is distinct from 'Synthetischer freigegebener Bericht' or result ? 'recipient_email'
    then raise exception 'Wrong printable report'; end if;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_approved_privacy_report_for_print(case_uuid);
    raise exception 'Print allowed without second factor';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
  perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetische neue Fassung', 1);
  if public.runa_approved_privacy_report_for_print(case_uuid) is not null
    then raise exception 'Stale approval returned'; end if;
end;
$$;
rollback;
