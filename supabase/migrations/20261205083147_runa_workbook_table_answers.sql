create table public.runa_workbook_table_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  lesson_id uuid not null,
  block_id uuid not null,
  workbook_title text not null,
  table_title text not null,
  layout jsonb not null check (jsonb_typeof(layout) = 'object'),
  entries jsonb not null check (jsonb_typeof(entries) = 'object' and octet_length(entries::text) <= 60000),
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug, lesson_id, block_id)
);

create index runa_workbook_table_answers_owner_export on public.runa_workbook_table_answers (user_id, id);
alter table public.runa_workbook_table_answers enable row level security;
revoke all on public.runa_workbook_table_answers from public, anon, authenticated, service_role;
grant select, delete on public.runa_workbook_table_answers to authenticated;
create policy runa_workbook_table_answers_owner_read on public.runa_workbook_table_answers for select to authenticated
  using (user_id = (select auth.uid()));
create policy runa_workbook_table_answers_owner_delete on public.runa_workbook_table_answers for delete to authenticated
  using (user_id = (select auth.uid()));

create function runa_member_access.save_workbook_table_answer(
  p_slug text, p_lesson uuid, p_block uuid, p_version integer, p_revision uuid, p_entries jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
  book public.runa_course_publications%rowtype;
  selected_block jsonb;
  table_layout jsonb;
  cell record;
  choices jsonb;
  row_index integer;
  column_index integer;
  saved_revision uuid;
begin
  if member is null or runa_member_access.can_read_course(p_slug) is distinct from true
      or jsonb_typeof(p_entries) is distinct from 'object'
      or p_entries = '{}'::jsonb or octet_length(p_entries::text) > 60000 then
    return null;
  end if;

  select * into book from public.runa_course_publications
  where slug = p_slug and visible and is_workbook and version = p_version for share;
  if not found then return null; end if;

  select block.value into selected_block
  from jsonb_array_elements(book.curriculum) chapter
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(chapter.value->'lessons') = 'array' then chapter.value->'lessons' else '[]'::jsonb end
  ) lesson
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(lesson.value->'blocks') = 'array' then lesson.value->'blocks' else '[]'::jsonb end
  ) block
  where lesson.value->>'id' = p_lesson::text and block.value->>'id' = p_block::text
    and block.value->>'kind' = 'table'
  limit 1;

  table_layout := selected_block->'table';
  if table_layout->'fillable' is distinct from 'true'::jsonb then return null; end if;

  for cell in select key, value from jsonb_each(p_entries) loop
    if cell.key !~ '^([0-9]|1[01])-[0-3]$' or jsonb_typeof(cell.value) <> 'string'
        or char_length(cell.value #>> '{}') > 300 or btrim(cell.value #>> '{}', E' \t\r\n') = '' then
      return null;
    end if;
    row_index := split_part(cell.key, '-', 1)::integer;
    column_index := split_part(cell.key, '-', 2)::integer;
    if table_layout->'rows'->row_index->column_index is distinct from '""'::jsonb then return null; end if;
    choices := table_layout->'choices'->column_index;
    if jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) > 0
        and not (choices ? (cell.value #>> '{}')) then return null; end if;
  end loop;

  if p_revision is null then
    insert into public.runa_workbook_table_answers
      (user_id, slug, lesson_id, block_id, workbook_title, table_title, layout, entries)
    values (member, p_slug, p_lesson, p_block, book.title, selected_block->>'text', table_layout, p_entries)
    on conflict (user_id, slug, lesson_id, block_id) do nothing
    returning revision into saved_revision;
  else
    update public.runa_workbook_table_answers
    set workbook_title = book.title, table_title = selected_block->>'text', layout = table_layout,
        entries = p_entries, revision = gen_random_uuid(), updated_at = now()
    where user_id = member and slug = p_slug and lesson_id = p_lesson and block_id = p_block
      and revision = p_revision
    returning revision into saved_revision;
  end if;
  return saved_revision;
end;
$function$;

revoke all on function runa_member_access.save_workbook_table_answer(text, uuid, uuid, integer, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.save_workbook_table_answer(text, uuid, uuid, integer, uuid, jsonb) to authenticated;

create function public.runa_save_workbook_table_answer(
  p_slug text, p_lesson uuid, p_block uuid, p_version integer, p_revision uuid, p_entries jsonb
)
returns uuid
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.save_workbook_table_answer(p_slug, p_lesson, p_block, p_version, p_revision, p_entries);
$function$;

revoke all on function public.runa_save_workbook_table_answer(text, uuid, uuid, integer, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.runa_save_workbook_table_answer(text, uuid, uuid, integer, uuid, jsonb) to authenticated;
