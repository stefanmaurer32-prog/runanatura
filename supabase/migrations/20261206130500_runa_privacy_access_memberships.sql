create function runa_privacy_internal.access_memberships(p_case uuid, p_offset integer default 0)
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

  if p_offset is null or p_offset < 0 or p_offset % 25 <> 0 then
    raise exception using errcode = '22023', message = 'Invalid memberships offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      pg_catalog.to_jsonb(item) - 'starts_at' order by item.starts_at desc, item.package_id
    ), '[]'::jsonb)
    from (
      select a.package_id, p.name as package_name, a.email, a.starts_at,
        (a.starts_at at time zone 'Europe/Zurich')::date as starts_on,
        (a.expires_at at time zone 'Europe/Zurich')::date as expires_on,
        (a.revoked_at at time zone 'Europe/Zurich')::date as revoked_on
      from public.runa_membership_assignments a
      left join public.runa_membership_packages p on p.id = a.package_id
      where a.user_id = subject_id
      order by a.starts_at desc, a.package_id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_memberships(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_memberships(uuid, integer) to authenticated;

create function public.runa_privacy_access_memberships(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_memberships(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_memberships(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_memberships(uuid, integer) to authenticated;
