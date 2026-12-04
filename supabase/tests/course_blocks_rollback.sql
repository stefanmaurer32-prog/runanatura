begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.blocks_admin',admin_id::text,true);
  perform set_config('runa.blocks_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  admin_id uuid := current_setting('runa.blocks_admin')::uuid;
  member_id uuid := current_setting('runa.blocks_member')::uuid;
  course text := gen_random_uuid()::text;
  image_id uuid := gen_random_uuid();
  image_url text := 'https://example.invalid/'||image_id||'-qa.png';
  lesson_key uuid := gen_random_uuid();
  structure jsonb := jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title','QA Kapitel','lessons',jsonb_build_array(jsonb_build_object(
      'id',lesson_key,'title','QA Lektion','text','Bestehender Inhalt','exercise','Praxis üben','minutes',4
    ))
  ));
  blocked jsonb := jsonb_set(structure,'{0,lessons,0,blocks}',jsonb_build_array(
    jsonb_build_object('id',gen_random_uuid(),'kind','image','text','QA Bild','url',image_url),
    jsonb_build_object('id',gen_random_uuid(),'kind','reflection','text','Was hast du bemerkt?')
  ));
begin
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.cms_media(id,file_name,file_path,file_url,file_type,folder,uploaded_by)
    values(image_id,'qa.png',image_id||'-qa.png',image_url,'image/png','cms-media',admin_id);
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook)
    values(course,'QA Inhaltsblöcke','','Geschützter Testinhalt',structure,true);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Legacy workbook publication failed'; end if;
  update public.runa_course_drafts set curriculum=blocked,revision=3 where slug=course;
  if not (public.runa_media_usage(image_id)->'used_by' ? 'Lernwelt')
     or runa_media_management.can_remove_object('cms-media',image_id||'-qa.png')
     or not exists(select 1 from public.runa_course_publications where slug=course and curriculum=structure) then
    raise exception 'A draft image lost protection or was exposed before publication';
  end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_drafts where slug=course)
     or not public.runa_set_course_lesson(course,lesson_key,1,true) then
    raise exception 'Draft access or original lesson progress failed';
  end if;
  if not exists(select 1 from public.runa_completed_course_lessons(course) where lesson_id=lesson_key) then
    raise exception 'The original lesson completion could not be read';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if not public.runa_set_course_publication(course,3,true) then raise exception 'New blocks could not be published'; end if;
  update public.runa_course_drafts set curriculum=structure,revision=5 where slug=course;
  if not (public.runa_media_usage(image_id)->'used_by' ? 'Lernwelt') then
    raise exception 'A published image lost protection after editing the draft';
  end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_publications p where p.slug=course and p.curriculum=blocked)
     or exists(select 1 from public.runa_completed_course_lessons(course))
     or not public.runa_set_course_lesson(course,lesson_key,2,true) then
    raise exception 'The signed-in member did not receive the current blocks and progress revision';
  end if;
end;
$verify$;
select 'Course block publication, media protection, legacy progress and access passed' as result;
rollback;
