begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.link_admin',admin_id::text,true);
  perform set_config('runa.link_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  admin_id uuid := current_setting('runa.link_admin')::uuid;
  member_id uuid := current_setting('runa.link_member')::uuid;
  course text := gen_random_uuid()::text;
  workbook text := gen_random_uuid()::text;
  lesson_key uuid := gen_random_uuid();
  structure jsonb := jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title','QA Kapitel','lessons',jsonb_build_array(jsonb_build_object(
      'id',lesson_key,'title','QA Lektion','text','Inhalt','exercise','Eine Übung','minutes',4
    ))
  ));
begin
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook)
    values(course,'QA Kurs','','Kursinhalt',structure,false),(workbook,'QA Arbeitsbuch','','Arbeitsbuchinhalt',structure,true);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Course release failed'; end if;
  update public.runa_course_drafts set revision=3,details=jsonb_build_object('linkedWorkbook',workbook) where slug=course;
  begin
    update public.runa_course_drafts set details=jsonb_build_object('linkedWorkbook',course) where slug=course;
    raise exception 'Self link was accepted';
  exception when check_violation then
    null;
  end;
  begin
    update public.runa_course_drafts set details=jsonb_build_object('linkedWorkbook',course) where slug=workbook;
    raise exception 'Workbook attachment on a workbook was accepted';
  exception when check_violation then
    null;
  end;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_publications p where p.slug=course and p.details ? 'linkedWorkbook')
     or not public.runa_set_course_lesson(course,lesson_key,1,true) then
    raise exception 'The draft leaked or existing progress could not be recorded';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Course link release failed'; end if;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_publications p where p.slug=course and p.version=1 and p.details->>'linkedWorkbook'=workbook)
     or exists(select 1 from public.runa_course_catalog(course) item where item.details ? 'linkedWorkbook')
     or exists(select 1 from public.runa_course_catalog(workbook))
     or not exists(select 1 from public.runa_completed_course_lessons(course) l where l.lesson_id=lesson_key) then
    raise exception 'The active link, catalogue isolation or progress is incorrect';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.runa_course_access_settings(slug,price_rappen) values(workbook,1500);
  if not public.runa_set_course_publication(workbook,1,true) then raise exception 'Workbook release failed'; end if;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_catalog(workbook) item where item.is_workbook and not item.can_open and item.price_rappen=1500)
     or exists(select 1 from public.runa_course_publications where slug=workbook) then
    raise exception 'The linked workbook lost its independent access rules';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if not public.runa_set_course_publication(workbook,2,false) then raise exception 'Workbook withdrawal failed'; end if;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_catalog(workbook)) then raise exception 'Hidden workbook leaked'; end if;
end;
$verify$;
select 'Linked workbook visibility, entitlement and legacy progress passed' as result;
rollback;
