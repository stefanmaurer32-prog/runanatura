-- Run against a disposable database with the synthetic admin and member fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);

do $$
declare
  accepted jsonb;
  repeated jsonb;
begin
  accepted := public.runa_submit_member_privacy_request('rectification', 'Synthetische Bemerkung');
  repeated := public.runa_submit_member_privacy_request('rectification', 'Darf den ersten Eingang nicht ändern');
  if accepted->>'created' is distinct from 'true' or repeated->>'created' is distinct from 'false'
     or accepted->>'reference' is null or accepted->>'reference' is distinct from repeated->>'reference'
  then raise exception 'Wrong case creation or repeat result'; end if;
  begin
    perform public.runa_submit_member_privacy_request('account_closure', '');
    raise exception 'Wrong flow used for account closure';
  exception when invalid_parameter_value then null;
  end;
  if exists (select 1 from public.runa_privacy_cases) then raise exception 'Member can read case table'; end if;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
do $$
begin
  if (select count(*) from public.runa_privacy_cases
      where request_kind = 'rectification' and intake_channel = 'account'
      and contact_email = 'member@example.invalid' and request_message = 'Synthetische Bemerkung') <> 1
  then raise exception 'Intake data incorrect'; end if;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform public.runa_submit_member_privacy_request('access', '');
    raise exception 'Anonymous intake allowed through member RPC';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
