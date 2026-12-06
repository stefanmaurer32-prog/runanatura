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
  delivery_id uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  today date := (now() at time zone 'Europe/Zurich')::date;
begin
  select id into strict request_id from public.runa_privacy_cases where request_kind = 'access';
  update public.runa_privacy_cases set identity_method = 'account' where id = request_id;
  select id into strict identity_event from public.runa_privacy_case_events
    where case_id = request_id and event_type = 'identity_reviewed';

  perform public.runa_save_privacy_report_draft(request_id, 'Geprüfter synthetischer Bericht', 0);
  approval := public.runa_approve_privacy_report(request_id, 1, identity_event);
  perform public.runa_record_privacy_report_delivery(request_id, approval, delivery_id, 'protected_link', today);
  perform public.runa_record_privacy_report_delivery(request_id, approval, delivery_id, 'protected_link', today);

  if (select count(*) from public.runa_privacy_report_deliveries
    where id = delivery_id and approval_id = approval and actor_id = auth.uid() and sent_on = today) <> 1 then
    raise exception 'Expected one recorded delivery for the approved revision';
  end if;
  begin
    perform public.runa_record_privacy_report_delivery(request_id, approval, delivery_id, 'encrypted_document', today);
    raise exception 'A recorded dispatch was overwritten';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.runa_record_privacy_report_delivery(request_id, approval, gen_random_uuid(), 'protected_link', today + 1);
    raise exception 'A future dispatch was accepted';
  exception when invalid_parameter_value then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  if exists (select 1 from public.runa_privacy_report_deliveries) then
    raise exception 'Delivery history readable without a second factor';
  end if;
  begin
    perform public.runa_record_privacy_report_delivery(request_id, approval, gen_random_uuid(), 'protected_link', today);
    raise exception 'Delivery accepted without a second factor';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
  perform public.runa_save_privacy_report_draft(request_id, 'Neue ungeprüfte Fassung', 1);
  begin
    perform public.runa_record_privacy_report_delivery(request_id, approval, gen_random_uuid(), 'protected_link', today);
    raise exception 'A stale approval was accepted';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.runa_privacy_report_deliveries where id = delivery_id) then
    raise exception 'Existing delivery history disappeared when the draft changed';
  end if;
end;
$$;
rollback;
