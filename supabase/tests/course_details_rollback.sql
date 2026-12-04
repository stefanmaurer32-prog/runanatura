begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.details_admin',admin_id::text,true);
  perform set_config('runa.details_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  admin_id uuid := current_setting('runa.details_admin')::uuid;
  member_id uuid := current_setting('runa.details_member')::uuid;
  course text := gen_random_uuid()::text;
  image_id uuid := gen_random_uuid();
  image_url text := 'https://example.invalid/'||image_id||'-qa.png';
  lesson_key uuid := gen_random_uuid();
  structure jsonb := jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title','QA Kapitel','lessons',jsonb_build_array(jsonb_build_object(
      'id',lesson_key,'title','QA Lektion','text','Geschützter Testinhalt','exercise','','minutes',10
    ))
  ));
  presentation jsonb := jsonb_build_object(
    'coverImage',image_url,'audience','Einsteigerinnen','prerequisites','Ein ruhiger Ort',
    'introVideo','https://example.invalid/qa-einfuehrung'
  );
begin
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.cms_media(id,file_name,file_path,file_url,file_type,folder,uploaded_by)
    values(image_id,'qa.png',image_id||'-qa.png',image_url,'image/png','cms-media',admin_id);
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
    values(course,'QA Kursdetails','','Geschützter Testinhalt',structure);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Legacy course publication failed'; end if;
  update public.runa_course_drafts set details=presentation,revision=3 where slug=course;
  if not (public.runa_media_usage(image_id)->'used_by' ? 'Lernwelt') then raise exception 'Draft cover is not protected'; end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_catalog(course) item where item.details='{}')
     or exists(select 1 from public.runa_course_drafts where slug=course)
     or not public.runa_set_course_lesson(course,lesson_key,1,true) then
    raise exception 'Draft metadata leaked or member could not complete lesson';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Metadata-only publication failed'; end if;
  update public.runa_course_drafts set details='{}',revision=5 where slug=course;
  if not (public.runa_media_usage(image_id)->'used_by' ? 'Lernwelt') then raise exception 'Published cover is not protected'; end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_publications p where p.slug=course and p.version=1 and p.details=presentation)
     or not exists(select 1 from public.runa_completed_course_lessons(course) l where l.lesson_id=lesson_key) then
    raise exception 'Published details or saved progress missing';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.runa_course_access_settings(slug,price_rappen) values(course,2000);
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_catalog(course) item
      where not item.can_open and item.details=presentation - 'introVideo')
     or exists(select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Catalogue omitted the description or leaked the protected video or lesson';
  end if;
end;
$verify$;
select 'Course details, progress, media protection and access passed' as result;
rollback;
