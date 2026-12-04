begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  page_id uuid := gen_random_uuid();
  page_slug text := 'qa-media-'||page_id;
  used_pdf uuid := gen_random_uuid();
  used_image uuid := gen_random_uuid();
  unused_audio uuid := gen_random_uuid();
  unused_download uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.cms_pages(id,slug,title,status) values(page_id,page_slug,'QA Medien','draft');
  insert into public.cms_published_pages(page_id,slug,snapshot)
    values(page_id,page_slug,jsonb_build_object('sections',jsonb_build_array(
      jsonb_build_object('image_url','https://example.invalid/objects/'||used_image||'-use.png?v=2')
    )));
  insert into public.cms_sections(page_id,section_key,section_type,button_url)
    values(page_id,'test-download','text','/downloads/'||used_pdf||'-used.pdf');

  insert into public.cms_media(id,file_name,file_path,file_url,file_type,folder,uploaded_by) values
    (used_image,'use.png',used_image||'-use.png','https://example.invalid/objects/'||used_image||'-use.png','image/png','cms-media',admin_id),
    (used_pdf,'used.pdf',used_pdf||'-used.pdf',null,'application/pdf','customer-documents',admin_id),
    (unused_audio,'unused.m4a',unused_audio||'-unused.m4a',null,'audio/mp4','meditations',admin_id),
    (unused_download,'unused.pdf',unused_download||'-unused.pdf',null,'application/pdf','shop-products',admin_id);
  -- Metadata-only fixture, rolled back without creating any file in Storage.
  insert into storage.objects(bucket_id,name) values('meditations',unused_audio||'-unused.m4a');
  perform set_config('runa.media_admin_id',admin_id::text,true);
  perform set_config('runa.media_member_id',member_id::text,true);
  perform set_config('runa.media_pdf',used_pdf::text,true);
  perform set_config('runa.media_image',used_image::text,true);
  perform set_config('runa.media_audio',unused_audio::text,true);
  perform set_config('runa.media_unused_download',unused_download::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  pdf uuid := current_setting('runa.media_pdf')::uuid;
  image uuid := current_setting('runa.media_image')::uuid;
  audio uuid := current_setting('runa.media_audio')::uuid;
  download uuid := current_setting('runa.media_unused_download')::uuid;
  current_usage jsonb;
  changed integer;
begin
  if has_function_privilege('anon','public.runa_media_usage(uuid)','EXECUTE') then
    raise exception 'Anonymous media access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.media_member_id'),true);
  begin
    perform public.runa_media_usage(pdf);
    raise exception 'Member can check private usage';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.media_admin_id'),true);
  if not (public.runa_media_usage(pdf)->'used_by' ? 'Seitenentwürfe')
     or not (public.runa_media_usage(image)->'used_by' ? 'Veröffentlichte Seiten')
     or runa_media_management.can_remove_object('customer-documents',pdf||'-used.pdf')
     or runa_media_management.can_remove_object('cms-media',image||'-use.png') then
    raise exception 'A reference from a draft or a published page was missed';
  end if;
  delete from public.cms_media where id in (pdf,image);
  get diagnostics changed = row_count;
  if changed<>0 then raise exception 'A referenced catalogue entry was deleted'; end if;
  current_usage := public.runa_media_usage(audio);
  if current_usage->>'stored' is distinct from 'true' or current_usage->'used_by' is distinct from '[]'::jsonb
     or not runa_media_management.can_remove_object('meditations',audio||'-unused.m4a') then
    raise exception 'An unused stored audio is not eligible for removing from the bucket';
  end if;
  delete from public.cms_media where id=audio;
  get diagnostics changed = row_count;
  if changed<>0 then raise exception 'Catalogue entry was removed before the stored file'; end if;
  delete from public.cms_media where id=download;
  get diagnostics changed = row_count;
  if changed<>1 then raise exception 'Unused private download could not be removed'; end if;
  if not exists(select 1 from public.cms_media m where m.file_url='/images/logo.png'
    and public.runa_media_usage(m.id)->'used_by' ? 'Fest in der Website eingebunden') then
    raise exception 'Standard website file was not protected';
  end if;
end;
$verify$;
select 'Media usage protection, private files, roles and cleanup ordering passed' as result;
rollback;
