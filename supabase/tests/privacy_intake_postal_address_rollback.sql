-- Synthetic fixtures only. Every insertion is rolled back.
begin;

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.runa_submit_guest_privacy_request(
  'access', 'Test', 'Gast', 'postal@example.invalid', null, E'  Testweg 1\n 9000 Testort\n'
);
select public.runa_submit_guest_privacy_request('access', 'Test', 'Gast', 'no-postal@example.invalid', null);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
select public.runa_submit_member_privacy_request('rectification', null, 'Testweg 2');
select public.runa_submit_member_privacy_request('rectification', null, 'Darf den ersten Eingang nicht ändern');

do $$
begin
  begin
    perform public.runa_submit_member_privacy_request('access', null, repeat('x', 501));
    raise exception 'Oversized address accepted';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.runa_privacy_cases where contact_address is not null)
  then raise exception 'Postal address visible to member'; end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, contact_address, intake_channel, received_on, due_on)
values ('access', 'Test', 'Manuell', 'manual@example.invalid', 'Testweg 3', 'phone', current_date, current_date + 30);

do $$
begin
  if not exists (select 1 from public.runa_privacy_cases where contact_email = 'postal@example.invalid'
      and contact_address = E'Testweg 1\n 9000 Testort')
    or not exists (select 1 from public.runa_privacy_cases where contact_email = 'no-postal@example.invalid'
      and contact_address is null)
    or not exists (select 1 from public.runa_privacy_cases where intake_channel = 'account'
      and contact_address = 'Testweg 2')
    or not exists (select 1 from public.runa_privacy_cases where contact_email = 'manual@example.invalid'
      and contact_address = 'Testweg 3')
  then raise exception 'Postal intake did not preserve expected addresses'; end if;
end;
$$;

do $$
declare
  target uuid;
  changed integer;
begin
  select id into strict target from public.runa_privacy_cases where contact_email = 'manual@example.invalid';

  update public.runa_privacy_cases set contact_address = null
    where id = target and contact_address_revision = 0;
  if not found then raise exception 'Address correction was not saved'; end if;

  update public.runa_privacy_cases set contact_address = 'Stale'
    where id = target and contact_address_revision = 0;
  if found then raise exception 'Stale correction overwrote the address'; end if;

  select count(*) into changed from public.runa_privacy_case_events
    where case_id = target and event_type = 'case_updated' and actor_id = auth.uid();
  if changed <> 1 or not exists (select 1 from public.runa_privacy_cases
      where id = target and contact_address is null and contact_address_revision = 1)
  then raise exception 'Incorrect address history or revision'; end if;

  update public.runa_privacy_cases set status = 'closed' where id = target;
  begin
    update public.runa_privacy_cases set contact_address = 'Closed' where id = target;
    raise exception 'Closed case allowed an address change';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

rollback;
