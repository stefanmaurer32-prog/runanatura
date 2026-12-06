-- Run on a disposable database with the synthetic admin fixture.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
values ('access', 'Test', 'Fristmitteilung', 'notice-test@example.invalid', 'phone', '2030-01-01', '2030-01-30');

do $$
declare
  target_id uuid;
begin
  select id into strict target_id from public.runa_privacy_cases where contact_email = 'notice-test@example.invalid';
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_log_privacy_deadline_notice(target_id, '2030-01-30', '2030-02-02');
    raise exception 'Second factor was not required';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

  perform public.runa_log_privacy_deadline_notice(target_id, '2030-01-30', '2030-02-02');
  begin
    perform public.runa_log_privacy_deadline_notice(target_id, '2030-01-30', '2030-02-02');
    raise exception 'Stale submission was accepted';
  exception when invalid_parameter_value then null;
  end;

  if (select due_on from public.runa_privacy_cases where id = target_id) <> '2030-02-02'
    or (select count(*) from public.runa_privacy_case_events
      where case_id = target_id and actor_id = auth.uid()
      and event_type = 'deadline_notice_logged' and due_on = '2030-02-02') <> 1 then
    raise exception 'Expected the new deadline and one audit event for the administrator';
  end if;

  update public.runa_privacy_cases set status = 'closed' where id = target_id;
  begin
    perform public.runa_log_privacy_deadline_notice(target_id, '2030-02-02', '2030-02-12');
    raise exception 'Closed case was accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
rollback;
