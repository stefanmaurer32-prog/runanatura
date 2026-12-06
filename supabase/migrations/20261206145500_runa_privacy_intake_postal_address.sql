alter table public.runa_privacy_cases
  add column contact_address text check (pg_catalog.char_length(contact_address) <= 500);

grant insert (contact_address) on public.runa_privacy_cases to authenticated, service_role;

create function runa_privacy_internal.submit_member_request(p_kind text, p_message text, p_contact_address text)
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
  postal_address text := nullif(pg_catalog.btrim(p_contact_address, E' \t\r\n'), '');
  message_clean text := nullif(pg_catalog.btrim(p_message), '');
begin
  if p_kind is null or p_kind not in ('access', 'rectification', 'erasure', 'restriction', 'withdrawal', 'portability', 'marketing_opt_out')
    or pg_catalog.char_length(message_clean) > 1500
    or pg_catalog.char_length(postal_address) > 500 then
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
    (requester_user_id, request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message, contact_address)
  values (caller, p_kind, coalesce(nullif(pg_catalog.btrim(given_name), ''), '–'),
    coalesce(nullif(pg_catalog.btrim(family_name), ''), '–'), address, 'account', request_day, request_day + 30, message_clean, postal_address)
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

revoke all on function runa_privacy_internal.submit_member_request(text, text, text) from public, anon, authenticated;
grant execute on function runa_privacy_internal.submit_member_request(text, text, text) to authenticated;

create function public.runa_submit_member_privacy_request(p_kind text, p_message text, p_contact_address text)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.submit_member_request(p_kind, p_message, p_contact_address);
$function$;

revoke all on function public.runa_submit_member_privacy_request(text, text, text) from public, anon, authenticated;
grant execute on function public.runa_submit_member_privacy_request(text, text, text) to authenticated;

-- Preserve callers using the previous RPC signature during rollout.
create or replace function public.runa_submit_member_privacy_request(p_kind text, p_message text)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.submit_member_request(p_kind, p_message, null::text);
$function$;

create function public.runa_submit_guest_privacy_request(
  p_kind text, p_first_name text, p_last_name text, p_email text, p_message text, p_contact_address text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  request_day date := (current_timestamp at time zone 'Europe/Zurich')::date;
  given_name text := pg_catalog.btrim(p_first_name);
  family_name text := pg_catalog.btrim(p_last_name);
  address text := pg_catalog.lower(pg_catalog.btrim(p_email));
  postal_address text := nullif(pg_catalog.btrim(p_contact_address, E' \t\r\n'), '');
  message_clean text := nullif(pg_catalog.btrim(p_message), '');
  case_reference bigint;
  day_count bigint;
  email_count bigint;
begin
  if p_kind is null or p_kind not in ('access', 'rectification', 'erasure', 'restriction', 'withdrawal', 'portability', 'marketing_opt_out')
    or given_name is null or pg_catalog.char_length(given_name) not between 1 and 120
    or family_name is null or pg_catalog.char_length(family_name) not between 1 and 120
    or address is null or pg_catalog.char_length(address) not between 3 and 254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+$'
    or pg_catalog.char_length(message_clean) > 1500
    or pg_catalog.char_length(postal_address) > 500 then
    raise exception using errcode = '22023', message = 'Invalid privacy request';
  end if;

  -- Serialize guest submissions so concurrent attempts cannot bypass the quotas.
  perform pg_catalog.pg_advisory_xact_lock(2061206, 111238);
  select count(*), count(*) filter (where contact_email = address)
  into day_count, email_count from public.runa_privacy_cases
  where intake_channel = 'public_form' and created_at >= current_timestamp - interval '1 day';
  if day_count >= 120 or email_count >= 3 then return null; end if;

  insert into public.runa_privacy_cases
    (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message, contact_address)
  values (p_kind, given_name, family_name, address, 'public_form', request_day, request_day + 30, message_clean, postal_address)
  returning reference into case_reference;
  return case_reference::text;
end;
$function$;

revoke all on function public.runa_submit_guest_privacy_request(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.runa_submit_guest_privacy_request(text,text,text,text,text,text) to service_role;

-- Preserve callers using the previous RPC signature during rollout.
create or replace function public.runa_submit_guest_privacy_request(p_kind text, p_first_name text, p_last_name text, p_email text, p_message text)
returns text
language sql
security invoker
set search_path = ''
as $function$
  select public.runa_submit_guest_privacy_request(p_kind, p_first_name, p_last_name, p_email, p_message, null::text);
$function$;
