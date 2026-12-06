-- Run against a disposable database with synthetic admin and member fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
select public.runa_submit_member_privacy_request('access', null);
select public.runa_submit_member_privacy_request('access', null);

do $$
begin
  if exists (select 1 from public.runa_privacy_intake_notifications)
  then raise exception 'Member can read notification queue'; end if;
end;
$$;

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.runa_submit_guest_privacy_request('rectification', 'Test', 'Gast', 'guest@example.invalid', 'Synthetische Bemerkung');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
begin
  if (select count(*) from public.runa_privacy_intake_notifications) <> 4 then
    raise exception 'Expected two queue entries per new case';
  end if;
  if (select count(*) from public.runa_email_templates
    where event_key in ('privacy_intake_customer', 'privacy_intake_admin') and released is null) <> 2
  then raise exception 'Notification templates are not both drafts'; end if;
  begin
    delete from public.runa_privacy_intake_notifications;
    raise exception 'Admin allowed to delete queue entries';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
