create schema runa_media_management;
revoke all on schema runa_media_management from public,anon,authenticated,service_role;
grant usage on schema runa_media_management to authenticated;

create function runa_media_management.media_references(p_id uuid,p_folder text,p_path text,p_url text)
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
    union all select 'Lernwelt',c.body::text from public.runa_course_drafts c
    union all select 'Lernwelt',c.body::text from public.runa_course_publications c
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

create function runa_media_management.catalog_status(p_media uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare
  item public.cms_media%rowtype;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select m.* into item from public.cms_media m where m.id=p_media;
  if not found then return null; end if;
  return jsonb_build_object(
    'used_by',runa_media_management.media_references(item.id,item.folder,item.file_path,item.file_url),
    'stored',exists(select 1 from storage.objects o where o.bucket_id=item.folder and o.name=item.file_path)
  );
end;
$$;

create function public.runa_media_usage(p_media uuid)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_media_management.catalog_status(p_media); $$;

create function runa_media_management.can_remove_object(p_bucket text,p_name text)
returns boolean language sql stable security definer set search_path=''
as $$
  select not exists (
    select 1 from public.cms_media m where m.folder=p_bucket and m.file_path=p_name
      and (auth.uid() is null or public.is_admin() is distinct from true
        or cardinality(runa_media_management.media_references(m.id,m.folder,m.file_path,m.file_url))>0)
  );
$$;

create function runa_media_management.can_remove_catalog_entry(p_media uuid)
returns boolean language sql stable security invoker set search_path=''
as $$
  select coalesce(
    jsonb_array_length(s->'used_by')=0 and s->>'stored'='false',
    false
  ) from (select runa_media_management.catalog_status(p_media) as s) status;
$$;

revoke all on function runa_media_management.media_references(uuid,text,text,text),runa_media_management.catalog_status(uuid),
  runa_media_management.can_remove_object(text,text),runa_media_management.can_remove_catalog_entry(uuid),public.runa_media_usage(uuid)
from public,anon,authenticated,service_role;
grant execute on function runa_media_management.catalog_status(uuid),runa_media_management.can_remove_object(text,text),
  runa_media_management.can_remove_catalog_entry(uuid),public.runa_media_usage(uuid)
to authenticated;

drop policy cms_media_keep_website_originals on public.cms_media;
create policy cms_media_keep_used_files on public.cms_media as restrictive for delete to authenticated
  using (runa_media_management.can_remove_catalog_entry(id));

create policy runa_keep_referenced_media_objects on storage.objects as restrictive for delete to authenticated
  using (runa_media_management.can_remove_object(bucket_id,name));

create index cms_media_bucket_and_path on public.cms_media(folder,file_path);
