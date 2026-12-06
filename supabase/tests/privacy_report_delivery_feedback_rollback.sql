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
  request_id uuid;
  identity_event bigint;
  approval bigint;
  dispatch_id uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
begin
  select id into strict request_id from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = request_id;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = request_id and event_type = 'identity_reviewed';
  perform public.runa_save_privacy_report_draft(request_id, 'Geprüfter synthetischer Bericht', 0);
  approval := public.runa_approve_privacy_report(request_id, 1, identity_event);
  perform public.runa_record_privacy_report_delivery(request_id, approval, dispatch_id, 'protected_link',
    (now() at time zone 'Europe/Zurich')::date);

  perform public.runa_record_privacy_report_delivery_feedback(request_id, dispatch_id, 'failed');
  perform public.runa_record_privacy_report_delivery_feedback(request_id, dispatch_id, 'failed');
  perform public.runa_record_privacy_report_delivery_feedback(request_id, dispatch_id, 'delivered');
  if (select array_agg(status order by id) from public.runa_privacy_report_delivery_feedback
    where delivery_id = dispatch_id and actor_id = auth.uid()) is distinct from array['failed', 'delivered']
    or (select count(*) from public.runa_privacy_report_deliveries d where d.id = dispatch_id) <> 1 then
    raise exception 'Expected two feedback entries and one unchanged dispatch';
  end if;

  begin
    perform public.runa_record_privacy_report_delivery_feedback(gen_random_uuid(), dispatch_id, 'failed');
    raise exception 'Feedback allowed on a mismatched case';
  exception when invalid_parameter_value then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  if exists (select 1 from public.runa_privacy_report_delivery_feedback) then
    raise exception 'Feedback visible without a second factor';
  end if;
  begin
    perform public.runa_record_privacy_report_delivery_feedback(request_id, dispatch_id, 'failed');
    raise exception 'Feedback allowed without a second factor';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
