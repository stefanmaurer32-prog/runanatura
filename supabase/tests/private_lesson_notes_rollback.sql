-- Synthetic accounts, course content and notes are discarded at rollback.
begin;
do $fixtures$
declare
  member uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  admin uuid := gen_random_uuid();
  course text := gen_random_uuid()::text;
  lesson uuid := gen_random_uuid();
begin
  perform set_config('runa.qa_note_member',member::text,true);
  perform set_config('runa.qa_note_other',other::text,true);
  perform set_config('runa.qa_note_admin',admin::text,true);
  perform set_config('runa.qa_note_course',course,true);
  perform set_config('runa.qa_note_lesson',lesson::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
  select id,id||'@example.invalid',now(),false from unnest(array[member,other,admin]) id;
  insert into public.user_roles(user_id,role) values (member,'member'),(other,'member'),(admin,'admin');
  insert into public.runa_course_drafts(slug,title,summary,body) values (course,'QA Notizen','','Kursinhalt');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,visible,version)
  values (course,'QA Notizen','','Kursinhalt',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),
    'title','Kapitel','lessons',jsonb_build_array(jsonb_build_object('id',lesson,'title','Testlektion','text','Lerninhalt',
    'minutes',null,'exercise','')))),true,1);
end;
$fixtures$;

set local role authenticated;
do $checks$
declare
  course text := current_setting('runa.qa_note_course');
  lesson uuid := current_setting('runa.qa_note_lesson')::uuid;
  old_note public.runa_private_lesson_notes%rowtype;
  new_note public.runa_private_lesson_notes%rowtype;
  affected integer;
begin
  if has_table_privilege('anon','public.runa_private_lesson_notes','SELECT')
    or has_table_privilege('authenticated','public.runa_private_lesson_notes','INSERT')
    or has_table_privilege('authenticated','public.runa_private_lesson_notes','UPDATE')
    or has_function_privilege('anon','public.runa_save_private_lesson_note(text,uuid,integer,uuid,text)','EXECUTE') then
    raise exception 'Unexpected private lesson note permissions';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_note_member'),true);
  if public.runa_save_private_lesson_note(course,lesson,2,null,'Veraltete Fassung')
    or public.runa_save_private_lesson_note(course,lesson,1,null,E' \n\t')
    or public.runa_save_private_lesson_note(course,lesson,1,null,repeat('x',4001))
    or public.runa_save_private_lesson_note(course,gen_random_uuid(),1,null,'Andere Lektion')
    or not public.runa_save_private_lesson_note(course,lesson,1,null,'Meine private Notiz') then
    raise exception 'Initial lesson note validation failed';
  end if;
  select * into strict old_note from public.runa_private_lesson_notes where slug=course;
  if old_note.course_title <> 'QA Notizen' or old_note.lesson_title <> 'Testlektion'
    or public.runa_save_private_lesson_note(course,lesson,1,null,'Doppeltes Anlegen')
    or not public.runa_save_private_lesson_note(course,lesson,1,old_note.revision,'Neue Fassung') then
    raise exception 'Lesson note snapshot or update failed';
  end if;
  select * into strict new_note from public.runa_private_lesson_notes where slug=course;
  if new_note.revision=old_note.revision or new_note.note<>'Neue Fassung'
    or public.runa_save_private_lesson_note(course,lesson,1,old_note.revision,'Veralteter Tab') then
    raise exception 'Lesson note revision was not enforced';
  end if;
  delete from public.runa_private_lesson_notes where id=new_note.id and revision=old_note.revision;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Outdated delete removed private note'; end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_note_other'),true);
  if exists(select 1 from public.runa_private_lesson_notes where slug=course)
    or public.runa_save_private_lesson_note(course,lesson,1,new_note.revision,'Fremde Notiz ändern') then
    raise exception 'Another member could read or modify the note';
  end if;
  delete from public.runa_private_lesson_notes where id=new_note.id;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Another member could delete the note'; end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_note_admin'),true);
  if exists(select 1 from public.runa_private_lesson_notes where id=new_note.id) then
    raise exception 'Administrator could read a member note';
  end if;
  update public.runa_course_publications set visible=false where slug=course;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_note_member'),true);
  if not exists(select 1 from public.runa_private_lesson_notes where id=new_note.id)
    or public.runa_save_private_lesson_note(course,lesson,1,new_note.revision,'Kurs bereits ausgeblendet') then
    raise exception 'Withdrawing the course lost the archive or allowed an edit';
  end if;
  delete from public.runa_private_lesson_notes where id=new_note.id and revision=new_note.revision;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'Owner could not delete the archived note'; end if;
end;
$checks$;
rollback;
