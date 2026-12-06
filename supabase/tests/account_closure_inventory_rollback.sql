-- Run against a disposable database with the synthetic admin and member fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
select public.runa_request_own_account_closure();

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);

do $$
declare
  case_uuid uuid;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  begin
    perform public.runa_account_closure_inventory(case_uuid);
    raise exception 'Inventory permitted without identity verification';
  exception when invalid_parameter_value then null;
  end;
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  if public.runa_account_closure_inventory(case_uuid)
      is distinct from '{"profiles":1,"memberships":2,"orders":1,"bookings":0}'::jsonb
  then raise exception 'Incorrect inventory or unexpected fields'; end if;
  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);
  begin
    perform public.runa_account_closure_inventory(case_uuid);
    raise exception 'Inventory visible to non-admin';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
