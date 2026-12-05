create function public.runa_course_lesson_completion_status(p_slug text, p_version integer)
returns table(lesson_id uuid, completed boolean)
language sql stable security invoker
set search_path = ''
as $function$
  select progress.lesson_id, progress.content_hash = current_lesson.content_hash
  from public.runa_course_publications publication
  join public.runa_course_lesson_progress progress on progress.slug = publication.slug
  cross join lateral (
    select public.runa_course_lesson_hash(publication.curriculum, progress.lesson_id) as content_hash
  ) current_lesson
  where publication.slug = p_slug and publication.visible and publication.version = p_version
    and progress.user_id = (select auth.uid())
    and current_lesson.content_hash is not null;
$function$;

revoke all on function public.runa_course_lesson_completion_status(text, integer) from public, anon, authenticated;
grant execute on function public.runa_course_lesson_completion_status(text, integer) to authenticated;

notify pgrst, 'reload schema';
