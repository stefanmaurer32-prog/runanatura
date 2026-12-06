-- Run against a disposable database with the synthetic admin fixture.
begin;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, status)
values
  ('access', 'Test', 'Offen', 'deadline-test@example.invalid', 'phone', '2030-01-01', '2030-01-20', 'received'),
  ('access', 'Test', 'Geschlossen', 'deadline-test@example.invalid', 'phone', '2030-01-01', '2030-01-20', 'closed'),
  ('access', 'Test', 'Noch nicht eingegangen', 'deadline-test@example.invalid', 'phone', '2030-01-08', '2030-01-20', 'received');

do $$
begin
  if runa_privacy_internal.queue_deadline_reminders('2030-01-06') <> 1 then
    raise exception 'Expected only one 14-day reminder';
  end if;
  if runa_privacy_internal.queue_deadline_reminders('2030-01-06') <> 0 then
    raise exception 'Duplicate 14-day reminder';
  end if;

  update public.runa_privacy_cases set due_on = '2030-01-21'
    where contact_email = 'deadline-test@example.invalid' and last_name = 'Offen';
  if runa_privacy_internal.queue_deadline_reminders('2030-01-07') <> 1 then
    raise exception 'Changed deadline did not produce a new reminder';
  end if;

  update public.runa_privacy_cases set status = 'closed'
    where contact_email = 'deadline-test@example.invalid' and last_name = 'Noch nicht eingegangen';
  if runa_privacy_internal.queue_deadline_reminders('2030-01-21') <> 0 then
    raise exception 'Reminder queued on the due date';
  end if;
  if runa_privacy_internal.queue_deadline_reminders('2030-01-23') <> 1 then
    raise exception 'Missed overnight run did not produce one overdue reminder';
  end if;
  if runa_privacy_internal.queue_deadline_reminders('2030-01-24') <> 0 then
    raise exception 'Overdue reminder repeated';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
do $$
begin
  if exists (select 1 from public.runa_privacy_deadline_reminders) then
    raise exception 'Administrator without two factors can read reminders';
  end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
do $$
begin
  if (select count(*) from public.runa_privacy_deadline_reminders) <> 3 then
    raise exception 'Unexpected reminder count for administrator';
  end if;
  if not exists (select 1 from public.runa_email_templates
    where event_key = 'privacy_deadline_admin' and released is null) then
    raise exception 'Missing editable reminder draft';
  end if;
end;
$$;

rollback;
