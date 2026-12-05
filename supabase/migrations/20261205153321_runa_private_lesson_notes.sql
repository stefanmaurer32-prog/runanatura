create table public.runa_private_lesson_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  lesson_id uuid not null,
  course_title text not null,
  lesson_title text not null,
  note text not null check (length(note) between 1 and 4000),
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug, lesson_id)
);

create index runa_private_lesson_notes_owner_list on public.runa_private_lesson_notes (user_id, id);
alter table public.runa_private_lesson_notes enable row level security;
revoke all on public.runa_private_lesson_notes from public, anon, authenticated, service_role;
grant select, delete on public.runa_private_lesson_notes to authenticated;
create policy runa_private_lesson_notes_read on public.runa_private_lesson_notes
  for select to authenticated using (user_id = (select auth.uid()));
create policy runa_private_lesson_notes_delete on public.runa_private_lesson_notes
  for delete to authenticated using (user_id = (select auth.uid()));

create function runa_member_access.save_private_lesson_note(
  p_slug text, p_lesson uuid, p_version integer, p_revision uuid, p_note text
)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
  course public.runa_course_publications%rowtype;
  saved_lesson_title text;
begin
  if member is null or runa_member_access.can_read_course(p_slug) is distinct from true
    or p_note is null or length(p_note) > 4000 or btrim(p_note, E' \t\r\n') = '' then
    return false;
  end if;

  select * into course from public.runa_course_publications
  where slug = p_slug and visible and version = p_version for share;
  if not found then return false; end if;

  select lesson.value->>'title' into saved_lesson_title
  from jsonb_array_elements(course.curriculum) chapter
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(chapter.value->'lessons') = 'array' then chapter.value->'lessons' else '[]'::jsonb end
  ) lesson
  where lesson.value->>'id' = p_lesson::text
  limit 1;
  if saved_lesson_title is null then return false; end if;

  if p_revision is null then
    insert into public.runa_private_lesson_notes (user_id, slug, lesson_id, course_title, lesson_title, note)
    values (member, p_slug, p_lesson, course.title, saved_lesson_title, p_note)
    on conflict (user_id, slug, lesson_id) do nothing;
  else
    update public.runa_private_lesson_notes
    set course_title = course.title, lesson_title = saved_lesson_title,
      note = p_note, revision = gen_random_uuid(), updated_at = now()
    where user_id = member and slug = p_slug and lesson_id = p_lesson and revision = p_revision;
  end if;
  return found;
end;
$function$;
revoke all on function runa_member_access.save_private_lesson_note(text, uuid, integer, uuid, text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.save_private_lesson_note(text, uuid, integer, uuid, text) to authenticated;

create function public.runa_save_private_lesson_note(
  p_slug text, p_lesson uuid, p_version integer, p_revision uuid, p_note text
)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.save_private_lesson_note(p_slug, p_lesson, p_version, p_revision, p_note);
$function$;
revoke all on function public.runa_save_private_lesson_note(text, uuid, integer, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.runa_save_private_lesson_note(text, uuid, integer, uuid, text) to authenticated;

notify pgrst, 'reload schema';
