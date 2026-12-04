alter table public.runa_course_drafts
  add column curriculum jsonb check (curriculum is null or (jsonb_typeof(curriculum) = 'array' and octet_length(curriculum::text) <= 180000));
alter table public.runa_course_publications
  add column curriculum jsonb check (curriculum is null or (jsonb_typeof(curriculum) = 'array' and octet_length(curriculum::text) <= 180000));
grant update (curriculum) on public.runa_course_drafts, public.runa_course_publications to authenticated;

create function public.runa_course_lesson_hash(p_curriculum jsonb, p_lesson uuid)
returns text
language sql immutable security invoker
set search_path = ''
as $function$
  select encode(sha256(convert_to(item.value::text, 'UTF8')), 'hex')
  from jsonb_array_elements(p_curriculum) chapter
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(chapter.value->'lessons') = 'array' then chapter.value->'lessons' else '[]'::jsonb end
  ) item
  where item.value->>'id' = p_lesson::text
  limit 1;
$function$;
revoke all on function public.runa_course_lesson_hash(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.runa_course_lesson_hash(jsonb, uuid) to authenticated;

create or replace function public.runa_set_course_publication(p_slug text, p_revision integer, p_publish boolean)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  draft public.runa_course_drafts%rowtype;
  affected integer;
begin
  if public.is_admin() is distinct from true or p_publish is null then return false; end if;
  select d.* into draft from public.runa_course_drafts d where d.slug = p_slug and d.revision = p_revision for update;
  if not found then return false; end if;

  if p_publish then
    if draft.curriculum is not null and (
      jsonb_array_length(draft.curriculum) = 0 or exists (
        select 1 from jsonb_array_elements(draft.curriculum) chapter
        where case when jsonb_typeof(chapter.value->'lessons') = 'array'
          then jsonb_array_length(chapter.value->'lessons') = 0 else true end
      )
    ) then return false; end if;

    insert into public.runa_course_publications as current_publication (slug, title, summary, body, curriculum)
    values (draft.slug, draft.title, draft.summary, draft.body, draft.curriculum)
    on conflict (slug) do update
      set title = excluded.title, summary = excluded.summary, body = excluded.body, curriculum = excluded.curriculum,
          visible = true,
          version = current_publication.version + case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum) then 1 else 0 end,
          published_at = case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum)
            then now() else current_publication.published_at end
    where not current_publication.visible
      or (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum)
         is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum);
  else
    update public.runa_course_publications set visible = false where slug = p_slug and visible;
  end if;

  get diagnostics affected = row_count;
  if affected = 0 then return false; end if;
  update public.runa_course_drafts set revision = revision + 1 where slug = p_slug and revision = p_revision;
  return true;
end;
$function$;

create table public.runa_course_lesson_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_publications(slug),
  lesson_id uuid not null,
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  primary key (user_id, slug, lesson_id)
);
create index runa_course_lesson_progress_slug on public.runa_course_lesson_progress (slug);
alter table public.runa_course_lesson_progress enable row level security;
revoke all on public.runa_course_lesson_progress from public, anon, authenticated;
grant select, insert, delete on public.runa_course_lesson_progress to authenticated;
grant update (content_hash) on public.runa_course_lesson_progress to authenticated;
create policy runa_course_lesson_read on public.runa_course_lesson_progress for select to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()));
create policy runa_course_lesson_write on public.runa_course_lesson_progress for all to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()))
  with check (user_id = (select auth.uid()) and (select public.runa_community_access()) and exists (
    select 1 from public.runa_course_publications p
    where p.slug = runa_course_lesson_progress.slug and p.visible
      and public.runa_course_lesson_hash(p.curriculum, runa_course_lesson_progress.lesson_id)
        = runa_course_lesson_progress.content_hash
  ));

create function public.runa_completed_course_lessons(p_slug text default null)
returns table(slug text, lesson_id uuid)
language sql stable security invoker
set search_path = ''
as $function$
  select progress.slug, progress.lesson_id
  from public.runa_course_lesson_progress progress
  join public.runa_course_publications p on p.slug = progress.slug
  where progress.user_id = (select auth.uid()) and p.visible
    and (p_slug is null or progress.slug = p_slug)
    and public.runa_course_lesson_hash(p.curriculum, progress.lesson_id) = progress.content_hash;
$function$;

create function public.runa_set_course_lesson(p_slug text, p_lesson uuid, p_version integer, p_completed boolean)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  digest text;
begin
  if public.runa_community_access() is distinct from true or p_completed is null then return false; end if;
  select public.runa_course_lesson_hash(p.curriculum, p_lesson) into digest
  from public.runa_course_publications p where p.slug = p_slug and p.visible and p.version = p_version;
  if digest is null then return false; end if;

  if p_completed then
    insert into public.runa_course_lesson_progress (user_id, slug, lesson_id, content_hash)
    values (auth.uid(), p_slug, p_lesson, digest)
    on conflict (user_id, slug, lesson_id) do update set content_hash = excluded.content_hash;
  else
    delete from public.runa_course_lesson_progress
    where user_id = auth.uid() and slug = p_slug and lesson_id = p_lesson and content_hash = digest;
  end if;

  return true;
end;
$function$;

revoke all on function public.runa_completed_course_lessons(text), public.runa_set_course_lesson(text, uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.runa_completed_course_lessons(text), public.runa_set_course_lesson(text, uuid, integer, boolean) to authenticated;

notify pgrst, 'reload schema';
