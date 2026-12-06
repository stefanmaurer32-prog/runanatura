alter table public.profiles
  add column birth_date date,
  add constraint runa_profile_birthday_valid check (
    birth_date between date '0001-01-01' and (current_timestamp at time zone 'Europe/Zurich')::date
  );

create or replace function runa_privacy_internal.access_profile(p_case uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  subject_id uuid;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select requester_user_id into subject_id
  from public.runa_privacy_cases
  where id = p_case and request_kind = 'access' and status in ('received', 'in_review')
    and identity_method is not null;
  if subject_id is null then
    raise exception using errcode = '22023', message = 'Verified open access request with linked account required';
  end if;

  return (
    select pg_catalog.jsonb_build_object(
      'account_email', u.email,
      'registered_on', (u.created_at at time zone 'Europe/Zurich')::date,
      'birth_date', p.birth_date,
      'first_name', p.first_name, 'last_name', p.last_name, 'phone', p.phone,
      'street', p.street, 'postal_code', p.postal_code, 'city', p.city, 'country', p.country
    )
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = subject_id
  );
end;
$function$;

