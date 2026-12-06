alter table public.runa_privacy_cases
  add column request_message text check (char_length(request_message) <= 1500);

create unique index runa_privacy_open_member_request
  on public.runa_privacy_cases(requester_user_id, request_kind)
  where requester_user_id is not null and request_kind <> 'account_closure' and status <> 'closed';

create function runa_privacy_internal.submit_member_request(p_kind text, p_message text)
returns jsonb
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
  new_case boolean;
  message_clean text := nullif(pg_catalog.btrim(p_message), '');
begin
  if p_kind is null or p_kind not in ('access', 'rectification', 'erasure', 'restriction', 'withdrawal', 'portability', 'marketing_opt_out')
    or pg_catalog.char_length(message_clean) > 1500 then
    raise exception using errcode = '22023', message = 'Invalid privacy request';
  end if;

  select u.email, p.first_name, p.last_name into address, given_name, family_name
  from auth.users u join public.user_roles r on r.user_id = u.id and r.role = 'member'
  left join public.profiles p on p.id = u.id
  where u.id = caller and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false);
  if address is null then
    raise exception using errcode = '42501', message = 'Confirmed member account required';
  end if;

  insert into public.runa_privacy_cases
    (requester_user_id, request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
  values (caller, p_kind, coalesce(nullif(pg_catalog.btrim(given_name), ''), '–'),
    coalesce(nullif(pg_catalog.btrim(family_name), ''), '–'), address, 'account', request_day, request_day + 30, message_clean)
  on conflict (requester_user_id, request_kind)
    where requester_user_id is not null and request_kind <> 'account_closure' and status <> 'closed'
  do nothing returning reference into case_reference;

  new_case := found;
  if not new_case then
    select reference into case_reference from public.runa_privacy_cases
    where requester_user_id = caller and request_kind = p_kind and status <> 'closed';
  end if;
  if case_reference is null then
    raise exception using errcode = '40001', message = 'Privacy intake changed; retry';
  end if;
  return pg_catalog.jsonb_build_object('reference', case_reference::text, 'created', new_case);
end;
$function$;

revoke all on function runa_privacy_internal.submit_member_request(text, text) from public, anon, authenticated;
grant execute on function runa_privacy_internal.submit_member_request(text, text) to authenticated;

create function public.runa_submit_member_privacy_request(p_kind text, p_message text)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.submit_member_request(p_kind, p_message);
$function$;

revoke all on function public.runa_submit_member_privacy_request(text, text) from public, anon, authenticated;
grant execute on function public.runa_submit_member_privacy_request(text, text) to authenticated;
