alter table public.runa_privacy_cases
  drop constraint runa_privacy_cases_intake_channel_check,
  add constraint runa_privacy_cases_intake_channel_check
    check (intake_channel in ('email', 'phone', 'letter', 'in_person', 'account', 'public_form'));

alter table public.runa_privacy_case_events
  alter column actor_id drop not null,
  add constraint runa_privacy_case_event_actor_required check (actor_id is not null or event_type = 'intake');

create index runa_privacy_guest_intake_time on public.runa_privacy_cases(created_at)
  where intake_channel = 'public_form';

grant select (reference, intake_channel, created_at, contact_email),
  insert (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
  on public.runa_privacy_cases to service_role;

create function public.runa_submit_guest_privacy_request(
  p_kind text, p_first_name text, p_last_name text, p_email text, p_message text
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
  message_clean text := nullif(pg_catalog.btrim(p_message), '');
  case_reference bigint;
  day_count bigint;
  email_count bigint;
begin
  if p_kind is null or p_kind not in ('access', 'rectification', 'erasure', 'restriction', 'withdrawal', 'portability', 'marketing_opt_out')
    or given_name is null or pg_catalog.char_length(given_name) not between 1 and 120
    or family_name is null or pg_catalog.char_length(family_name) not between 1 and 120
    or address is null or pg_catalog.char_length(address) not between 3 and 254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+$'
    or pg_catalog.char_length(message_clean) > 1500 then
    raise exception using errcode = '22023', message = 'Invalid privacy request';
  end if;

  -- Serialize guest submissions so concurrent attempts cannot bypass the quotas.
  perform pg_catalog.pg_advisory_xact_lock(2061206, 111238);
  select count(*), count(*) filter (where contact_email = address)
  into day_count, email_count from public.runa_privacy_cases
  where intake_channel = 'public_form' and created_at >= current_timestamp - interval '1 day';
  if day_count >= 120 or email_count >= 3 then return null; end if;

  insert into public.runa_privacy_cases
    (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, request_message)
  values (p_kind, given_name, family_name, address, 'public_form', request_day, request_day + 30, message_clean)
  returning reference into case_reference;
  return case_reference::text;
end;
$function$;

revoke all on function public.runa_submit_guest_privacy_request(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.runa_submit_guest_privacy_request(text,text,text,text,text) to service_role;
