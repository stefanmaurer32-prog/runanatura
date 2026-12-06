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
  approval bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = case_uuid and event_type = 'identity_reviewed';
  perform public.runa_save_privacy_report_draft(case_uuid, E'Bericht\n\n[Quellen ergänzen.]', 0);
  begin
    perform public.runa_approve_privacy_report(case_uuid, 1, identity_event);
    raise exception 'Unfinished outline approved';
  exception when invalid_parameter_value then null;
  end;

  perform public.runa_save_privacy_report_draft(case_uuid, 'Geprüfter synthetischer Bericht', 1);
  approval := public.runa_approve_privacy_report(case_uuid, 2, identity_event);
  if approval is null or approval is distinct from public.runa_approve_privacy_report(case_uuid, 2, identity_event)
    or (select count(*) from public.runa_privacy_case_events
      where case_id = case_uuid and event_type = 'report_approved') <> 1
  then raise exception 'Duplicate or missing approval'; end if;

  perform public.runa_save_privacy_report_draft(case_uuid, 'Neue Fassung', 2);
  begin
    perform public.runa_approve_privacy_report(case_uuid, 2, identity_event);
    raise exception 'Stale revision approved';
  exception when serialization_failure then null;
  end;
  update public.runa_privacy_cases set identity_method = 'manual' where id = case_uuid;
  begin
    perform public.runa_approve_privacy_report(case_uuid, 3, identity_event);
    raise exception 'Stale identity approved';
  exception when serialization_failure then null;
  end;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.runa_privacy_report_approvals
    where report_revision = 2 and approved_body = 'Geprüfter synthetischer Bericht'
      and recipient_email = 'member@example.invalid')
  then raise exception 'Approved snapshot not preserved'; end if;
end;
$$;
rollback;
