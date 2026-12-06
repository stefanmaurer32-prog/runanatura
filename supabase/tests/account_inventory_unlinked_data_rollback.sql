-- Run against a disposable database with synthetic accounts and storage fixtures.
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
  inventory jsonb;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  inventory := public.runa_account_closure_inventory(case_uuid);
  if not (inventory @> '{"owned_files":2,"possible_email_bookings":1,"possible_email_orders":1}'::jsonb)
  then raise exception 'Incorrect file ownership or e-mail matches'; end if;
  if inventory::text like '%@%' then raise exception 'Email address exposed'; end if;
end;
$$;
rollback;
