create function runa_privacy_internal.access_profile(p_case uuid)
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
      'first_name', p.first_name, 'last_name', p.last_name, 'phone', p.phone,
      'street', p.street, 'postal_code', p.postal_code, 'city', p.city, 'country', p.country
    )
    from public.profiles p where p.id = subject_id
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_profile(uuid) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_profile(uuid) to authenticated;

create function public.runa_privacy_access_profile(p_case uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_profile(p_case);
$function$;

revoke all on function public.runa_privacy_access_profile(uuid) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_profile(uuid) to authenticated;
