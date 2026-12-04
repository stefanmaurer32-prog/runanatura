begin;

do $fixtures$
declare
  editor_id uuid := gen_random_uuid();
  reader_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
begin
  if has_table_privilege('anon','public.runa_course_reading_positions','select')
    or has_table_privilege('authenticated','public.runa_course_reading_positions','insert')
    or has_table_privilege('authenticated','public.runa_course_reading_positions','update')
    or has_function_privilege('anon','public.runa_record_course_opening(text,uuid,integer)','execute') then
    raise exception 'Reading position grants are too broad';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (editor_id,editor_id||'@example.invalid',now(),false),
    (reader_id,reader_id||'@example.invalid',now(),false),
    (other_id,other_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (editor_id,'admin'),(reader_id,'member'),(other_id,'member');
  perform set_config('runa.reading_editor',editor_id::text,true);
  perform set_config('runa.reading_reader',reader_id::text,true);
  perform set_config('runa.reading_other',other_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  editor_id uuid := current_setting('runa.reading_editor')::uuid;
  reader_id uuid := current_setting('runa.reading_reader')::uuid;
  other_id uuid := current_setting('runa.reading_other')::uuid;
  course text := gen_random_uuid()::text;
  locked_course text := gen_random_uuid()::text;
  hidden_course text := gen_random_uuid()::text;
  first_lesson uuid := gen_random_uuid();
  second_lesson uuid := gen_random_uuid();
  structure jsonb := jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title','Kapitel','lessons',jsonb_build_array(
      jsonb_build_object('id',first_lesson,'title','Erste Lektion','text','Inhalt','exercise','','minutes',4),
      jsonb_build_object('id',second_lesson,'title','Zweite Lektion','text','Inhalt','exercise','','minutes',5)
    )
  ));
begin
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  insert into public.runa_course_drafts(slug,title,body,curriculum) values
    (course,'Offener Kurs','Lerntext',structure),
    (locked_course,'Gesperrter Kurs','Lerntext',structure),
    (hidden_course,'Verborgener Kurs','Lerntext',structure);
  insert into public.runa_course_access_settings(slug,price_rappen) values(locked_course,1500);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Open course release failed'; end if;
  if not public.runa_set_course_publication(locked_course,1,true) then raise exception 'Locked course release failed'; end if;
  if not public.runa_set_course_publication(hidden_course,1,true) then raise exception 'Hidden course initial release failed'; end if;
  if not public.runa_set_course_publication(hidden_course,2,false) then raise exception 'Hiding course failed'; end if;

  perform set_config('request.jwt.claim.sub',reader_id::text,true);
  if public.runa_record_course_opening(locked_course,first_lesson,1)
     or public.runa_record_course_opening(hidden_course,first_lesson,1)
     or public.runa_record_course_opening(course,gen_random_uuid(),1)
     or public.runa_record_course_opening(course,first_lesson,2) then
    raise exception 'Unavailable or invalid lesson was recorded';
  end if;
  if not public.runa_record_course_opening(course,first_lesson,1) then raise exception 'Recording first opening failed'; end if;
  if not public.runa_record_course_opening(course,second_lesson,1) then raise exception 'Recording last opening failed'; end if;
  if not exists(select 1 from public.runa_course_reading_positions p where p.slug=course and p.lesson_id=second_lesson and p.user_id=reader_id)
    or (select count(*) from public.runa_course_reading_positions where slug=course) <> 1
    or exists(select 1 from public.runa_completed_course_lessons(course)) then
    raise exception 'Reading did not replace the position or marked a lesson completed';
  end if;
  if not public.runa_set_course_lesson(course,second_lesson,1,true) then raise exception 'Explicit completion failed'; end if;

  perform set_config('request.jwt.claim.sub',other_id::text,true);
  if exists(select 1 from public.runa_course_reading_positions where slug=course) then raise exception 'Another member saw reading data'; end if;
  if not public.runa_record_course_opening(course,first_lesson,1) then raise exception 'Second account recording failed'; end if;
  if not exists(select 1 from public.runa_course_reading_positions p where p.slug=course and p.lesson_id=first_lesson and p.user_id=other_id) then
    raise exception 'Second account has no independent reading position';
  end if;

  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  if exists(select 1 from public.runa_course_reading_positions where slug=course) then raise exception 'Admin saw personal reading data'; end if;
  update public.runa_course_drafts set curriculum=structure #- '{0,lessons,1}',revision=3 where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Unequal publication revision failed'; end if;
  perform set_config('request.jwt.claim.sub',reader_id::text,true);
  if public.runa_record_course_opening(course,first_lesson,1) or public.runa_record_course_opening(course,second_lesson,2) then
    raise exception 'Old version or removed lesson could still be recorded';
  end if;
  if not public.runa_record_course_opening(course,first_lesson,2) then raise exception 'Opening current version failed'; end if;
end;
$verify$;
select 'Reading positions, own account checks, visibility, stale revisions and explicit completion passed' as result;
rollback;
