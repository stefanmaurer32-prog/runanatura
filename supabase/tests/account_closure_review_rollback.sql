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
  first_review bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  begin
    perform public.runa_record_closure_review(case_uuid, 'ready', 'Test');
    raise exception 'Unverified request marked ready';
  exception when invalid_parameter_value then null;
  end;

  first_review := public.runa_record_closure_review(case_uuid, 'hold', 'Prüfung offen');
  if first_review is distinct from public.runa_record_closure_review(case_uuid, 'hold', 'Prüfung offen')
  then raise exception 'Duplicate review'; end if;

  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  perform public.runa_record_closure_review(case_uuid, 'ready', 'Identität geprüft');

  if (select count(*) from public.runa_privacy_closure_reviews where case_id = case_uuid) <> 2
  then raise exception 'Missing review history'; end if;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  if exists(select 1 from public.runa_privacy_closure_reviews)
  then raise exception 'Review visible without second factor'; end if;
  begin
    perform public.runa_record_closure_review(case_uuid, 'hold', 'Test');
    raise exception 'Review written without second factor';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
