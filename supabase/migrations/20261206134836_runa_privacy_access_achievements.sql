create function runa_privacy_internal.access_achievements(p_case uuid, p_offset integer default 0)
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
    raise exception using errcode = '22023', message = 'Invalid achievements offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      item.details order by item.recorded_at desc, item.kind, item.id
    ), '[]'::jsonb)
    from (
      select records.*
      from (
        select c.id, c.issued_at as recorded_at, 'confirmation' as kind,
          pg_catalog.jsonb_build_object(
            'kind', 'confirmation', 'id', c.id, 'title', c.course_title, 'slug', c.slug,
            'course_version', c.course_version, 'participant_name', c.participant_name,
            'is_workbook', c.is_workbook, 'lesson_count', c.lesson_count,
            'recorded_on', (c.issued_at at time zone 'Europe/Zurich')::date
          ) as details
        from public.runa_course_participation_confirmations c where c.user_id = subject_id
        union all
        select a.id, a.awarded_at, 'award', pg_catalog.jsonb_build_object(
          'kind', 'award', 'id', a.id, 'title', a.title, 'message', a.message, 'symbol', a.symbol,
          'metric', a.metric, 'achieved', a.achieved,
          'recorded_on', (a.awarded_at at time zone 'Europe/Zurich')::date
        )
        from public.runa_growth_awards a where a.user_id = subject_id
      ) records
      order by records.recorded_at desc, records.kind, records.id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_achievements(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_achievements(uuid, integer) to authenticated;

create function public.runa_privacy_access_achievements(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_achievements(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_achievements(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_achievements(uuid, integer) to authenticated;
