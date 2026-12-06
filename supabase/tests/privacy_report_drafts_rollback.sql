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
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'access';
  begin
    perform public.runa_save_privacy_report_draft(case_uuid, 'Synthetischer Entwurf', 0);
    raise exception 'Unverified case accepted';
  exception when invalid_parameter_value then null;
  end;

  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  if public.runa_save_privacy_report_draft(case_uuid, 'Synthetischer Entwurf', 0) <> 1
    or public.runa_save_privacy_report_draft(case_uuid, 'Zweite Fassung', 1) <> 2
  then raise exception 'Invalid revision'; end if;

  begin
    perform public.runa_save_privacy_report_draft(case_uuid, 'Veraltete Bearbeitung', 1);
    raise exception 'Stale edit accepted';
  exception when serialization_failure then null;
  end;

  if (select count(*) from public.runa_privacy_case_events
      where case_id = case_uuid and event_type = 'report_draft_saved') <> 2
  then raise exception 'Missing save audit'; end if;

  update public.runa_privacy_cases set identity_method = null where id = case_uuid;
  if exists (select 1 from public.runa_privacy_report_drafts where case_id = case_uuid)
  then raise exception 'Draft available after identity reset'; end if;
end;
$$;
rollback;
