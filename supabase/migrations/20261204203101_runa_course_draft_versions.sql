create table public.runa_course_draft_versions (
  id bigint generated always as identity primary key,
  slug text not null references public.runa_course_drafts(slug) on delete cascade,
  saved_at timestamptz not null default clock_timestamp(),
  title text not null,
  summary text not null,
  body text not null,
  curriculum jsonb,
  is_workbook boolean not null,
  details jsonb not null
);

create index runa_course_draft_versions_slug_id
  on public.runa_course_draft_versions (slug,id desc);

alter table public.runa_course_draft_versions enable row level security;
revoke all on public.runa_course_draft_versions from public, anon, authenticated;
grant select on public.runa_course_draft_versions to authenticated;
create policy runa_course_draft_versions_read on public.runa_course_draft_versions
  for select to authenticated using ((select public.is_admin()));

-- The trigger owns the snapshot write. Authenticated users only receive read access.
create function runa_member_access.record_course_draft_version()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and (old.title,old.summary,old.body,old.curriculum,old.is_workbook,old.details)
    is not distinct from (new.title,new.summary,new.body,new.curriculum,new.is_workbook,new.details)
  then
    return new;
  end if;

  insert into public.runa_course_draft_versions (slug,title,summary,body,curriculum,is_workbook,details)
    values (new.slug,new.title,new.summary,new.body,new.curriculum,new.is_workbook,new.details);
  return new;
end;
$function$;
revoke all on function runa_member_access.record_course_draft_version() from public, anon, authenticated;

create trigger runa_record_course_draft_version
  after insert or update of title,summary,body,curriculum,is_workbook,details on public.runa_course_drafts
  for each row execute function runa_member_access.record_course_draft_version();

insert into public.runa_course_draft_versions (slug,title,summary,body,curriculum,is_workbook,details)
  select slug,title,summary,body,curriculum,is_workbook,details from public.runa_course_drafts;

create function public.runa_restore_course_draft_version(p_slug text, p_revision integer, p_version_id bigint)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  affected integer;
begin
  if public.is_admin() is distinct from true or p_revision is null or p_revision not between 1 and 2147483646
    or p_version_id is null or p_version_id < 1 then
    return false;
  end if;

  update public.runa_course_drafts d
    set title=v.title, summary=v.summary, body=v.body, curriculum=v.curriculum, is_workbook=v.is_workbook,
      details=v.details, revision=d.revision+1
    from public.runa_course_draft_versions v
    where v.slug=p_slug and v.id=p_version_id and d.slug=v.slug and d.revision=p_revision
      and (d.title,d.summary,d.body,d.curriculum,d.is_workbook,d.details)
        is distinct from (v.title,v.summary,v.body,v.curriculum,v.is_workbook,v.details);

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;
revoke all on function public.runa_restore_course_draft_version(text,integer,bigint) from public, anon, authenticated;
grant execute on function public.runa_restore_course_draft_version(text,integer,bigint) to authenticated;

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
    union all select 'Lernwelt-Versionen',concat_ws(chr(10),v.body,v.curriculum::text,v.details::text) from public.runa_course_draft_versions v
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

notify pgrst, 'reload schema';
