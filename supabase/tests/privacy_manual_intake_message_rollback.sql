-- Use a disposable database with the synthetic administrator fixture.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
do $$
begin
  begin
    insert into public.runa_privacy_cases
      (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
    values ('access', 'Test', 'Person', 'manual@example.invalid', 'phone', current_date, current_date + 30, 'Test');
    raise exception 'An admin without AAL2 created a case';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
values ('access', 'Test', 'Person', 'manual@example.invalid', 'phone', current_date, current_date + 30, E'Test\nBemerkung');

do $$
begin
  if not exists (select 1 from public.runa_privacy_cases
    where contact_email = 'manual@example.invalid' and request_message = E'Test\nBemerkung')
  then raise exception 'Manual remarks were not stored'; end if;

  begin
    insert into public.runa_privacy_cases
      (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
    values ('access', 'Test', 'Person', 'long@example.invalid', 'letter', current_date, current_date + 30, repeat('x', 1501));
    raise exception 'Oversized remarks accepted';
  exception when check_violation then null;
  end;
end;
$$;
rollback;
