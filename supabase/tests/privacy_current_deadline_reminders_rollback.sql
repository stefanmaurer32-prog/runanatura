begin;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
values ('access', 'Test', 'Vormerkung', 'deadline-view@example.invalid', 'phone', '2030-01-01', '2030-01-20');
select runa_privacy_internal.queue_deadline_reminders('2030-01-06');
update public.runa_privacy_cases set due_on = '2030-01-21' where contact_email = 'deadline-view@example.invalid';
select runa_privacy_internal.queue_deadline_reminders('2030-01-20');

set local role authenticated;
do $$
begin
  if (select array_agg(days_relative) from public.runa_current_privacy_deadline_reminders)
      is distinct from array[-1]::smallint[] then
    raise exception 'Only reminders for the current deadline should be visible';
  end if;
end;
$$;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
do $$
begin
  if exists (select 1 from public.runa_current_privacy_deadline_reminders) then
    raise exception 'Administrator without two factors can see current reminders';
  end if;
end;
$$;

reset role;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
update public.runa_privacy_cases set status = 'closed' where contact_email = 'deadline-view@example.invalid';
do $$
begin
  if exists (select 1 from public.runa_current_privacy_deadline_reminders) then
    raise exception 'Closed case should have no current reminders';
  end if;
end;
$$;
rollback;
