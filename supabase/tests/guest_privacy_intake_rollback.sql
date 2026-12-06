-- Run against a disposable database with synthetic records only.
begin;
set local role anon;
do $$
begin
  begin
    perform public.runa_submit_guest_privacy_request('access', 'Test', 'Person', 'guest@example.invalid', null);
    raise exception 'Anonymous direct RPC allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare
  reference text;
begin
  reference := public.runa_submit_guest_privacy_request('access', 'Test', 'Person', 'Guest@EXAMPLE.invalid', 'Synthetische Anfrage');
  if reference is null then raise exception 'Missing case reference'; end if;
  perform public.runa_submit_guest_privacy_request('access', 'Test', 'Person', 'guest@example.invalid', null);
  perform public.runa_submit_guest_privacy_request('access', 'Test', 'Person', 'guest@example.invalid', null);
  if public.runa_submit_guest_privacy_request('access', 'Test', 'Person', 'guest@example.invalid', null) is not null
  then raise exception 'Quota bypass'; end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.runa_privacy_cases where intake_channel = 'public_form'
      and requester_user_id is null and identity_method is null and contact_email = 'guest@example.invalid') <> 3
  then raise exception 'Guest cases wrongly associated'; end if;
  if (select count(*) from public.runa_privacy_case_events where event_type = 'intake' and actor_id is null) <> 3
  then raise exception 'Guest intake not audited'; end if;
end;
$$;
rollback;
