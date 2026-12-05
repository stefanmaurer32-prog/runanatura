-- Keep source progress rows private and expose only course-level aggregates.
create function runa_member_access.admin_course_progress_summary(p_slug text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true or not exists (
    select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return (
    with publication as (
      select p.slug, p.title, p.version, p.curriculum
      from public.runa_course_publications p
      where p.slug = p_slug and p.visible and p.curriculum is not null
    ),
    lessons as materialized (
      select lesson.value->>'id' as id, lesson.value->>'title' as title,
        chapter.position as chapter_order, lesson.position as lesson_order
      from publication p
      cross join lateral jsonb_array_elements(p.curriculum)
        with ordinality as chapter(value, position)
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(chapter.value->'lessons') = 'array'
          then chapter.value->'lessons' else '[]'::jsonb end
      ) with ordinality as lesson(value, position)
      where lesson.value->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ),
    hashes as materialized (
      select l.id::uuid as lesson_id, public.runa_course_lesson_hash(p.curriculum, l.id::uuid) as content_hash
      from lessons l cross join publication p
    ),
    marks as (
      select mark.user_id, mark.lesson_id
      from publication p
      join public.runa_course_lesson_progress mark on mark.slug = p.slug
      join hashes h on h.lesson_id = mark.lesson_id and h.content_hash = mark.content_hash
      join auth.users u on u.id = mark.user_id and u.email_confirmed_at is not null and not u.is_anonymous
      where exists (
        select 1 from public.user_roles r where r.user_id = mark.user_id and r.role = 'member'
      )
    ),
    per_member as (
      select count(*) as completed from marks group by user_id
    ),
    per_lesson as (
      select lesson_id, count(*) as completed from marks group by lesson_id
    )
    select jsonb_build_object(
      'title', p.title,
      'version', p.version,
      'members_with_completions', (select count(*) from per_member),
      'members_finished', (select count(*) from per_member m where m.completed = (select count(*) from lessons)),
      'lessons', coalesce((
        select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'completed', coalesce(c.completed, 0))
          order by l.chapter_order, l.lesson_order)
        from lessons l left join per_lesson c on c.lesson_id = l.id::uuid
      ), '[]'::jsonb)
    )
    from publication p
  );
end;
$function$;

revoke all on function runa_member_access.admin_course_progress_summary(text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.admin_course_progress_summary(text) to authenticated;

create function public.runa_admin_course_progress_summary(p_slug text)
returns jsonb
language sql stable security invoker
set search_path = ''
as $function$
  select runa_member_access.admin_course_progress_summary(p_slug);
$function$;

revoke all on function public.runa_admin_course_progress_summary(text) from public, anon, authenticated, service_role;
grant execute on function public.runa_admin_course_progress_summary(text) to authenticated;

notify pgrst, 'reload schema';
