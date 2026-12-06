create function runa_privacy_internal.access_development(p_case uuid, p_offset integer default 0)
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
    raise exception using errcode = '22023', message = 'Invalid development offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      item.fields order by item.created_at desc, item.kind, item.id
    ), '[]'::jsonb)
    from (
      select records.*
      from (
        select g.id, g.created_at, 'goal' as kind, pg_catalog.jsonb_build_object(
          'kind', 'goal', 'id', g.id, 'title', g.title, 'next_step', g.next_step,
          'target_on', g.target_on, 'source_result_id', g.source_result_id,
          'source_title', g.source_title, 'learning_slug', g.learning_slug,
          'created_on', (g.created_at at time zone 'Europe/Zurich')::date
        ) as fields
        from public.runa_development_goals g where g.user_id = subject_id
        union all
        select t.id, t.created_at, 'task', pg_catalog.jsonb_build_object(
          'kind', 'task', 'id', t.id, 'goal_id', g.id, 'goal_title', g.title,
          'title', t.title, 'due_on', t.due_on, 'completed', t.completed,
          'created_on', (t.created_at at time zone 'Europe/Zurich')::date
        )
        from public.runa_development_tasks t
        join public.runa_development_goals g on g.id = t.goal_id and g.user_id = t.user_id
        where t.user_id = subject_id
        union all
        select c.id, c.created_at, 'check_in', pg_catalog.jsonb_build_object(
          'kind', 'check_in', 'id', c.id, 'goal_id', g.id, 'goal_title', g.title,
          'recorded_on', c.recorded_on, 'progress', c.progress, 'note', c.note,
          'created_on', (c.created_at at time zone 'Europe/Zurich')::date
        )
        from public.runa_development_check_ins c
        join public.runa_development_goals g on g.id = c.goal_id and g.user_id = c.user_id
        where c.user_id = subject_id
      ) records
      order by records.created_at desc, records.kind, records.id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_development(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_development(uuid, integer) to authenticated;

create function public.runa_privacy_access_development(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_development(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_development(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_development(uuid, integer) to authenticated;
