create function runa_privacy_internal.access_registration(p_case uuid, p_offset integer default 0)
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
    raise exception using errcode = '22023', message = 'Invalid registration offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(item)), '[]'::jsonb)
    from (
      select c.email, c.accepted_at, c.activated_at, c.terms_document_id, c.privacy_document_id,
        terms.version as terms_version, privacy.version as privacy_version,
        terms.title as terms_title, privacy.title as privacy_title
      from public.runa_registration_consents c
      left join public.legal_document_versions terms on terms.id = c.terms_document_id
      left join public.legal_document_versions privacy on privacy.id = c.privacy_document_id
      where c.user_id = subject_id
      limit 1 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_registration(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_registration(uuid, integer) to authenticated;

create function public.runa_privacy_access_registration(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_registration(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_registration(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_registration(uuid, integer) to authenticated;
