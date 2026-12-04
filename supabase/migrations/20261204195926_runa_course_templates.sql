alter table public.runa_course_drafts
  add column is_template boolean not null default false;

create policy runa_course_templates_are_private_on_insert on public.runa_course_publications
  as restrictive for insert to authenticated
  with check (exists (
    select 1 from public.runa_course_drafts d where d.slug=runa_course_publications.slug and not d.is_template
  ));

create policy runa_course_templates_are_private_on_update on public.runa_course_publications
  as restrictive for update to authenticated
  using (true)
  with check (exists (
    select 1 from public.runa_course_drafts d where d.slug=runa_course_publications.slug and not d.is_template
  ));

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
  if not found or draft.is_template then return false; end if;

  if p_publish then
    if draft.curriculum is not null and (
      jsonb_array_length(draft.curriculum) = 0 or exists (
        select 1 from jsonb_array_elements(draft.curriculum) chapter
        where case when jsonb_typeof(chapter.value->'lessons') = 'array'
          then jsonb_array_length(chapter.value->'lessons') = 0 else true end
      )
    ) then return false; end if;

    if draft.is_workbook and not exists (
      select 1 from jsonb_array_elements(draft.curriculum) chapter
      cross join lateral jsonb_array_elements(chapter.value->'lessons') lesson
      where jsonb_typeof(lesson.value->'exercise') = 'string'
        and (lesson.value->>'exercise') ~ '[^[:space:]]'
    ) then return false; end if;

    insert into public.runa_course_publications as current_publication (slug, title, summary, body, curriculum, is_workbook)
    values (draft.slug, draft.title, draft.summary, draft.body, draft.curriculum, draft.is_workbook)
    on conflict (slug) do update
      set title = excluded.title, summary = excluded.summary, body = excluded.body, curriculum = excluded.curriculum,
          is_workbook = excluded.is_workbook,
          visible = true,
          version = current_publication.version + case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook) then 1 else 0 end,
          published_at = case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook)
            then now() else current_publication.published_at end
    where not current_publication.visible
      or (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
         is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook);
  else
    update public.runa_course_publications set visible = false where slug = p_slug and visible;
  end if;

  get diagnostics affected = row_count;
  if affected = 0 then return false; end if;
  update public.runa_course_drafts set revision = revision + 1 where slug = p_slug and revision = p_revision;
  return true;
end;
$function$;
