-- Store the workbook format in the draft and in the published snapshot.
alter table public.runa_course_drafts
  add column is_workbook boolean not null default false check (not is_workbook or curriculum is not null);
alter table public.runa_course_publications
  add column is_workbook boolean not null default false check (not is_workbook or curriculum is not null);
grant update (is_workbook) on public.runa_course_drafts, public.runa_course_publications to authenticated;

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

-- Keep the existing catalogue fields and access checks, and expose the format as one extra field.
drop function public.runa_course_catalog(text);
drop function runa_member_access.course_catalog(text);

create function runa_member_access.course_catalog(p_slug text)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[],is_workbook boolean)
language sql stable security definer
set search_path = ''
as $function$
  select item.slug, item.title, item.summary, item.curriculum is not null,
    coalesce(rule.price_rappen,0), coalesce(rule.package_only,false), runa_member_access.can_read_course(item.slug),
    array(
      select p.name from public.runa_membership_courses linked
      join public.runa_membership_packages p on p.id = linked.package_id
      where linked.slug = item.slug and p.listed order by p.name
    ), item.is_workbook
  from public.runa_course_publications item
  left join public.runa_course_access_settings rule on rule.slug = item.slug
  where item.visible and (p_slug is null or item.slug = p_slug)
    and auth.uid() is not null and (select public.runa_community_access())
  order by item.published_at desc, item.slug;
$function$;
revoke all on function runa_member_access.course_catalog(text) from public, anon, authenticated;
grant execute on function runa_member_access.course_catalog(text) to authenticated;

create function public.runa_course_catalog(p_slug text default null)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[],is_workbook boolean)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.course_catalog(p_slug);
$function$;
revoke all on function public.runa_course_catalog(text) from public, anon, authenticated;
grant execute on function public.runa_course_catalog(text) to authenticated;

notify pgrst, 'reload schema';
