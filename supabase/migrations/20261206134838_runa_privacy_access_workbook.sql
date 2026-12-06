create function runa_privacy_internal.access_workbook(p_case uuid, p_offset integer default 0)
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
    raise exception using errcode = '22023', message = 'Invalid workbook offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      item.details order by item.updated_at desc, item.kind, item.id
    ), '[]'::jsonb)
    from (
      select records.*
      from (
        select a.id, a.updated_at, 'text' as kind, pg_catalog.jsonb_build_object(
          'kind', 'text', 'id', a.id, 'workbook_title', a.workbook_title, 'lesson_title', a.lesson_title,
          'answer', a.answer, 'updated_on', (a.updated_at at time zone 'Europe/Zurich')::date
        ) as details
        from public.runa_workbook_answers a where a.user_id = subject_id
        union all
        select t.id, t.updated_at, 'table', pg_catalog.jsonb_build_object(
          'kind', 'table', 'id', t.id, 'workbook_title', t.workbook_title, 'table_title', t.table_title,
          'layout', t.layout, 'entries', t.entries,
          'updated_on', (t.updated_at at time zone 'Europe/Zurich')::date
        )
        from public.runa_workbook_table_answers t where t.user_id = subject_id
      ) records
      order by records.updated_at desc, records.kind, records.id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_workbook(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_workbook(uuid, integer) to authenticated;

create function public.runa_privacy_access_workbook(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_workbook(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_workbook(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_workbook(uuid, integer) to authenticated;
