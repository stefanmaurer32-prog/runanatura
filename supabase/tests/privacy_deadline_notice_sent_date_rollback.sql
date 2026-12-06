-- Run on a disposable database with the synthetic admin fixture.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
values ('access', 'Test', 'Versanddatum', 'notice-date@example.invalid', 'phone', '2020-01-01', '2020-01-30');

do $$
declare
  target_id uuid;
  invalid_date date;
begin
  select id into strict target_id from public.runa_privacy_cases where contact_email = 'notice-date@example.invalid';

  foreach invalid_date in array array[date '2019-12-31', date '2020-02-03', null] loop
    begin
      perform public.runa_log_privacy_deadline_notice(target_id, '2020-01-30', '2020-02-02', invalid_date);
      raise exception 'Invalid dispatch date was accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.runa_log_privacy_deadline_notice(target_id, '2020-01-30', '9999-02-02', '9999-02-01');
    raise exception 'Future dispatch date was accepted';
  exception when invalid_parameter_value then null;
  end;

  perform public.runa_log_privacy_deadline_notice(target_id, '2020-01-30', '2020-02-02', '2020-01-29');
  if (select count(*) from public.runa_privacy_case_events
      where case_id = target_id and actor_id = auth.uid() and event_type = 'deadline_notice_logged'
        and due_on = '2020-02-02' and notice_sent_on = '2020-01-29'
        and recorded_at > '2020-02-02') <> 1 then
    raise exception 'Expected the dispatch date and recorded timestamp separately';
  end if;
end;
$$;
rollback;
