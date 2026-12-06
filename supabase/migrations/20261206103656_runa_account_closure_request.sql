alter table public.runa_privacy_cases
  add column requester_user_id uuid references auth.users(id) on delete set null,
  drop constraint runa_privacy_cases_intake_channel_check,
  add constraint runa_privacy_cases_intake_channel_check
    check (intake_channel in ('email', 'phone', 'letter', 'in_person', 'account'));

create unique index runa_privacy_open_account_closure
  on public.runa_privacy_cases(requester_user_id)
  where requester_user_id is not null and request_kind = 'account_closure' and status <> 'closed';

create function runa_privacy_internal.request_own_account_closure()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller uuid := auth.uid();
  address text;
  given_name text;
  family_name text;
  request_day date := (current_timestamp at time zone 'Europe/Zurich')::date;
  case_reference bigint;
begin
  select u.email, p.first_name, p.last_name into address, given_name, family_name
  from auth.users u
  join public.user_roles r on r.user_id = u.id and r.role = 'member'
  left join public.profiles p on p.id = u.id
  where u.id = caller and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false);

  if address is null then
    raise exception using errcode = '42501', message = 'Confirmed member account required';
  end if;

  insert into public.runa_privacy_cases
    (requester_user_id, request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
  values (caller, 'account_closure', coalesce(nullif(pg_catalog.btrim(given_name), ''), '–'),
    coalesce(nullif(pg_catalog.btrim(family_name), ''), '–'), address, 'account', request_day, request_day + 30)
  on conflict (requester_user_id)
    where requester_user_id is not null and request_kind = 'account_closure' and status <> 'closed'
  do nothing returning reference into case_reference;

  if case_reference is null then
    select reference into case_reference from public.runa_privacy_cases
    where requester_user_id = caller and request_kind = 'account_closure' and status <> 'closed';
  end if;
  return case_reference;
end;
$function$;

revoke all on function runa_privacy_internal.request_own_account_closure() from public, anon, authenticated;
grant usage on schema runa_privacy_internal to authenticated;
grant execute on function runa_privacy_internal.request_own_account_closure() to authenticated;

create function public.runa_request_own_account_closure()
returns bigint
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.request_own_account_closure();
$function$;

revoke all on function public.runa_request_own_account_closure() from public, anon, authenticated;
grant execute on function public.runa_request_own_account_closure() to authenticated;
