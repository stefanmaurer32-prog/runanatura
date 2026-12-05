alter table public.runa_course_drafts
  add column details jsonb not null default '{}'::jsonb
  constraint runa_course_draft_details_shape check (
    jsonb_typeof(details)='object'
    and details - array['coverImage','audience','prerequisites','introVideo'] = '{}'::jsonb
    and (not (details ? 'coverImage') or (jsonb_typeof(details->'coverImage')='string' and char_length(details->>'coverImage')<=1400))
    and (not (details ? 'audience') or (jsonb_typeof(details->'audience')='string' and char_length(details->>'audience')<=600))
    and (not (details ? 'prerequisites') or (jsonb_typeof(details->'prerequisites')='string' and char_length(details->>'prerequisites')<=600))
    and (not (details ? 'introVideo') or (jsonb_typeof(details->'introVideo')='string' and char_length(details->>'introVideo')<=1400))
  );

alter table public.runa_course_publications
  add column details jsonb not null default '{}'::jsonb
  constraint runa_course_published_details_shape check (
    jsonb_typeof(details)='object'
    and details - array['coverImage','audience','prerequisites','introVideo'] = '{}'::jsonb
    and (not (details ? 'coverImage') or (jsonb_typeof(details->'coverImage')='string' and char_length(details->>'coverImage')<=1400))
    and (not (details ? 'audience') or (jsonb_typeof(details->'audience')='string' and char_length(details->>'audience')<=600))
    and (not (details ? 'prerequisites') or (jsonb_typeof(details->'prerequisites')='string' and char_length(details->>'prerequisites')<=600))
    and (not (details ? 'introVideo') or (jsonb_typeof(details->'introVideo')='string' and char_length(details->>'introVideo')<=1400))
  );

grant update (details) on public.runa_course_drafts, public.runa_course_publications to authenticated;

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

    insert into public.runa_course_publications as current_publication (slug, title, summary, body, curriculum, is_workbook, details)
    values (draft.slug, draft.title, draft.summary, draft.body, draft.curriculum, draft.is_workbook, draft.details)
    on conflict (slug) do update
      set title = excluded.title, summary = excluded.summary, body = excluded.body, curriculum = excluded.curriculum,
          is_workbook = excluded.is_workbook,
          details = excluded.details,
          visible = true,
          version = current_publication.version + case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook) then 1 else 0 end,
          published_at = case when
            (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
            is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook)
            or current_publication.details is distinct from excluded.details
            then now() else current_publication.published_at end
    where not current_publication.visible
      or (current_publication.title, current_publication.summary, current_publication.body, current_publication.curriculum, current_publication.is_workbook)
         is distinct from (excluded.title, excluded.summary, excluded.body, excluded.curriculum, excluded.is_workbook)
      or current_publication.details is distinct from excluded.details;
  else
    update public.runa_course_publications set visible = false where slug = p_slug and visible;
  end if;

  get diagnostics affected = row_count;
  if affected = 0 then return false; end if;
  update public.runa_course_drafts set revision = revision + 1 where slug = p_slug and revision = p_revision;
  return true;
end;
$function$;

drop function public.runa_course_catalog(text);
drop function runa_member_access.course_catalog(text);

create function runa_member_access.course_catalog(p_slug text)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[],is_workbook boolean,details jsonb)
language sql stable security definer
set search_path = ''
as $function$
  select item.slug, item.title, item.summary, item.curriculum is not null,
    coalesce(rule.price_rappen,0), coalesce(rule.package_only,false), runa_member_access.can_read_course(item.slug),
    array(
      select p.name from public.runa_membership_courses linked
      join public.runa_membership_packages p on p.id = linked.package_id
      where linked.slug = item.slug and p.listed order by p.name
    ), item.is_workbook, item.details - 'introVideo'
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
  price_rappen integer,package_only boolean,can_open boolean,package_names text[],is_workbook boolean,details jsonb)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.course_catalog(p_slug);
$function$;
revoke all on function public.runa_course_catalog(text) from public, anon, authenticated;
grant execute on function public.runa_course_catalog(text) to authenticated;

notify pgrst, 'reload schema';

create or replace function runa_media_management.media_references(p_id uuid,p_folder text,p_path text,p_url text)
returns text[] language sql stable security invoker set search_path=''
as $$
  with documents(source,body) as (
    select 'Veröffentlichte Seiten',p.snapshot::text from public.cms_published_pages p
    union all select 'Seitenentwürfe',to_jsonb(s)::text from public.cms_sections s
    union all select 'Seitenversionen',r.snapshot::text from public.cms_revisions r
    union all select 'Designverwaltung',d.settings::text from public.cms_design d
    union all select 'Designversionen',d.settings::text from public.cms_design_revisions d
    union all select 'Menüverwaltung',to_jsonb(n)::text from public.cms_menu_configuration n
    union all select 'Menüverwaltung',n.url from public.cms_navigation n
    union all select 'Website-Einstellungen',to_jsonb(s)::text from public.cms_settings s
    union all select 'Angebote und Kategorien',to_jsonb(o)::text from public.offers o
    union all select 'Angebote und Kategorien',c.image_url from public.offer_categories c
    union all select 'Meditationsbibliothek',to_jsonb(a)::text from public.runa_audio_entries a
    union all select 'Klangbibliothek',to_jsonb(s)::text from public.runa_sound_tracks s
    union all select 'Lernwelt',concat_ws(chr(10),c.body,c.curriculum::text,c.details::text) from public.runa_course_drafts c
    union all select 'Lernwelt',concat_ws(chr(10),c.body,c.curriculum::text,c.details::text) from public.runa_course_publications c
    union all select 'Naturkompass',c.definition::text from public.runa_compass_drafts c
    union all select 'Naturkompass',c.definition::text from public.runa_compass_publications c
    union all select 'E-Mail-Vorlagen',to_jsonb(e)::text from public.runa_email_templates e
    union all select 'E-Mail-Versionen',v.draft::text from public.runa_email_template_versions v
    union all select 'E-Mail-Platzhalter',e.fixed_value from public.runa_email_placeholders e
    union all select 'Rechtliche Dokumente',l.content::text from public.legal_document_versions l
    union all select 'Kundenprofile',p.avatar_url from public.profiles p
    union all select 'Community',p.body from public.runa_community_posts p
    union all select 'Community',r.body from public.runa_community_replies r
  ), sources as (
    select d.source from documents d where
      strpos(d.body,nullif(p_path,''))>0
      or strpos(d.body,nullif(p_url,''))>0
      or strpos(d.body,p_id::text)>0
    union all
    select 'Weitere Einträge in der Medienbibliothek'
    where exists(select 1 from public.cms_media m where m.id<>p_id and (
      (m.folder is not distinct from p_folder and m.file_path=p_path) or m.file_url=nullif(p_url,'')
    ))
    union all
    -- Standardbilder are also referenced by the deployed templates and styles.
    select 'Fest in der Website eingebunden'
    where p_folder='cms-media' and p_path=any(array[
      '/images/logo.png','/images/background.webp','/images/branch.png','/images/atelier.png',
      '/images/atelier-room.png','/images/weg.png','/images/kreis.png','/images/circle-room.png',
      '/images/bluten.png','/images/wald.png','/images/kraft.png','/images/flower.png',
      '/images/gift.png','/images/method.png','/images/room.png','/images/symbol.png'
    ])
  )
  select coalesce(array_agg(distinct s.source order by s.source),array[]::text[]) from sources s;
$$;
