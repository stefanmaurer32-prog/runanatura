begin;

do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  if has_table_privilege('anon','public.runa_course_draft_versions','select')
    or has_function_privilege('anon','public.runa_restore_course_draft_version(text,integer,bigint)','execute')
    or has_table_privilege('authenticated','public.runa_course_draft_versions','update')
    or has_table_privilege('authenticated','public.runa_course_draft_versions','insert')
    or has_table_privilege('authenticated','public.runa_course_draft_versions','delete') then
    raise exception 'History privileges are too broad';
  end if;
  if exists (select 1 from public.runa_course_drafts draft
    where not exists (select 1 from public.runa_course_draft_versions v where v.slug=draft.slug)) then
    raise exception 'An existing draft lacks its initial snapshot';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.history_admin',admin_id::text,true);
  perform set_config('runa.history_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  admin_id uuid := current_setting('runa.history_admin')::uuid;
  member_id uuid := current_setting('runa.history_member')::uuid;
  course text := gen_random_uuid()::text;
  other_course text := gen_random_uuid()::text;
  cover_id uuid := gen_random_uuid();
  cover_path text := cover_id||'-history.png';
  cover_url text := 'https://example.invalid/'||cover_path;
  lesson_key uuid := gen_random_uuid();
  curriculum_a jsonb := jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title','QA Kapitel','lessons',jsonb_build_array(jsonb_build_object(
      'id',lesson_key,'title','QA Lektion','text','Erste Übung','exercise','Meine Notiz','minutes',4
    ))
  ));
  curriculum_b jsonb := jsonb_set(curriculum_a,'{0,lessons,0,text}','"Zweite Übung"'::jsonb);
  saved_a bigint;
  saved_b bigint;
  foreign_version bigint;
begin
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.cms_media(id,file_name,file_path,file_url,file_type,folder,uploaded_by)
    values(cover_id,'history.png',cover_path,cover_url,'image/png','cms-media',admin_id);
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook,details)
    values(course,'QA Fassung A','Erster Entwurf','Einführung A',curriculum_a,true,jsonb_build_object('coverImage',cover_url));
  select id into strict saved_a from public.runa_course_draft_versions where slug=course;
  insert into public.runa_course_drafts(slug,title,summary,body,is_template)
    values(other_course,'Andere Vorlage','','Anderes Material',true);
  select id into strict foreign_version from public.runa_course_draft_versions where slug=other_course;

  update public.runa_course_drafts set title='QA Fassung B',body='Einführung B',curriculum=curriculum_b,details='{}',revision=2 where slug=course;
  select id into strict saved_b from public.runa_course_draft_versions where slug=course and title='QA Fassung B';
  if not public.runa_set_course_publication(course,2,true) then raise exception 'Current draft release failed'; end if;
  if (select count(*) from public.runa_course_draft_versions where slug=course) <> 2 then
    raise exception 'Releasing the same contents added an extra snapshot';
  end if;
  if not (public.runa_media_usage(cover_id)->'used_by' ? 'Lernwelt-Versionen')
    or runa_media_management.can_remove_object('cms-media',cover_path) then
    raise exception 'The archived cover is no longer protected';
  end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_draft_versions where slug=course)
     or public.runa_restore_course_draft_version(course,3,saved_a)
     or not public.runa_set_course_lesson(course,lesson_key,1,true) then
    raise exception 'Private history or existing member progress is broken';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if public.runa_restore_course_draft_version(course,2,saved_a)
     or public.runa_restore_course_draft_version(course,3,foreign_version)
     or public.runa_restore_course_draft_version(course,3,saved_b) then
    raise exception 'Stale, cross-course or unchanged restore was accepted';
  end if;
  if not public.runa_restore_course_draft_version(course,3,saved_a) then raise exception 'Restore failed'; end if;
  if not exists(select 1 from public.runa_course_drafts d where d.slug=course and d.revision=4
     and d.title='QA Fassung A' and d.curriculum=curriculum_a and d.is_workbook and d.details->>'coverImage'=cover_url)
     or (select count(*) from public.runa_course_draft_versions where slug=course) <> 3 then
    raise exception 'Restore did not create an independent snapshot of the former draft';
  end if;
  update public.runa_course_drafts set title=title,revision=5 where slug=course and revision=4;
  if (select count(*) from public.runa_course_draft_versions where slug=course) <> 3 then
    raise exception 'An unchanged save generated a snapshot';
  end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if not exists(select 1 from public.runa_course_publications p where p.slug=course and p.title='QA Fassung B'
    and p.version=1 and p.curriculum=curriculum_b)
    or not exists(select 1 from public.runa_completed_course_lessons(course) done where done.lesson_id=lesson_key) then
    raise exception 'Draft restore changed the published course or progress';
  end if;
end;
$verify$;
select 'Course history, restores, media and private access passed' as result;
rollback;
