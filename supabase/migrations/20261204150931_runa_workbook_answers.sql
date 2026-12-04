create table public.runa_workbook_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  lesson_id uuid not null,
  workbook_title text not null,
  lesson_title text not null,
  exercise_hash text not null check (exercise_hash ~ '^[a-f0-9]{64}$'),
  answer text not null check (length(answer) between 1 and 5000),
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug, lesson_id)
);
create index runa_workbook_answers_owner_export on public.runa_workbook_answers (user_id, id);
alter table public.runa_workbook_answers enable row level security;
revoke all on public.runa_workbook_answers from public, anon, authenticated, service_role;
grant select, delete on public.runa_workbook_answers to authenticated;
create policy runa_workbook_answers_owner_read on public.runa_workbook_answers for select to authenticated
  using (user_id = (select auth.uid()));
create policy runa_workbook_answers_owner_delete on public.runa_workbook_answers for delete to authenticated
  using (user_id = (select auth.uid()));

-- Owners retain their own answers when a workbook is withdrawn or access ends.
-- New answers and edits always require a current published exercise.
create function runa_member_access.save_workbook_answer(
  p_slug text, p_lesson uuid, p_exercise_hash text, p_revision uuid, p_answer text
)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
  book public.runa_course_publications%rowtype;
  item jsonb;
  exercise text;
  digest text;
begin
  if member is null or runa_member_access.can_read_course(p_slug) is distinct from true
      or p_answer is null or length(btrim(p_answer, E' \t\r\n')) = 0 or length(p_answer) > 5000 then
    return false;
  end if;

  select * into book from public.runa_course_publications
  where slug = p_slug and visible and is_workbook for share;
  if not found then return false; end if;

  select lesson.value into item
  from jsonb_array_elements(book.curriculum) chapter
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(chapter.value->'lessons') = 'array' then chapter.value->'lessons' else '[]'::jsonb end
  ) lesson
  where lesson.value->>'id' = p_lesson::text
  limit 1;

  exercise := btrim(item->>'exercise', E' \t\r\n');
  if exercise is null or exercise = '' then return false; end if;
  digest := encode(sha256(convert_to(exercise, 'UTF8')), 'hex');
  if digest is distinct from p_exercise_hash then return false; end if;

  if p_revision is null then
    insert into public.runa_workbook_answers
      (user_id, slug, lesson_id, workbook_title, lesson_title, exercise_hash, answer)
    values (member, p_slug, p_lesson, book.title, item->>'title', digest, p_answer)
    on conflict (user_id, slug, lesson_id) do nothing;
  else
    update public.runa_workbook_answers
    set workbook_title = book.title, lesson_title = item->>'title', exercise_hash = digest,
        answer = p_answer, revision = gen_random_uuid(), updated_at = now()
    where user_id = member and slug = p_slug and lesson_id = p_lesson and revision = p_revision;
  end if;
  return found;
end;
$function$;
revoke all on function runa_member_access.save_workbook_answer(text, uuid, text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.save_workbook_answer(text, uuid, text, uuid, text) to authenticated;

create function public.runa_save_workbook_answer(
  p_slug text, p_lesson uuid, p_exercise_hash text, p_revision uuid, p_answer text
)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.save_workbook_answer(p_slug, p_lesson, p_exercise_hash, p_revision, p_answer);
$function$;
revoke all on function public.runa_save_workbook_answer(text, uuid, text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.runa_save_workbook_answer(text, uuid, text, uuid, text) to authenticated;
