-- Run against a disposable database with synthetic admin and member fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);

do $$
declare
  reference bigint;
begin
  if public.runa_own_account_closure_status() is not null then
    raise exception 'Unexpected open case';
  end if;
  reference := public.runa_request_own_account_closure();
  if public.runa_own_account_closure_status()
    is distinct from jsonb_build_object('reference', reference::text, 'status', 'received')
  then raise exception 'Incorrect status or extra fields'; end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","aal":"aal1"}', true);
do $$
begin
  if public.runa_own_account_closure_status() is not null then
    raise exception 'Another member can see the request';
  end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
update public.runa_privacy_cases set status = 'closed' where request_kind = 'account_closure';

select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
do $$
begin
  if public.runa_own_account_closure_status() is not null then
    raise exception 'Closed case exposed as open';
  end if;
end;
$$;
rollback;
