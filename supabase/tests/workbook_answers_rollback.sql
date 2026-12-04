-- All synthetic books, accounts and answers are removed at rollback.
begin;
do $fixtures$
declare
  member uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  admin uuid := gen_random_uuid();
  book text := gen_random_uuid()::text;
  lesson uuid := gen_random_uuid();
begin
  perform set_config('runa.workbook_member',member::text,true);
  perform set_config('runa.workbook_other',other::text,true);
  perform set_config('runa.workbook_admin',admin::text,true);
  perform set_config('runa.workbook_slug',book,true);
  perform set_config('runa.workbook_lesson',lesson::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
  select id,id||'@example.invalid',now(),false from unnest(array[member,other,admin]) id;
  insert into public.user_roles(user_id,role) values (member,'member'),(other,'member'),(admin,'admin');
  insert into public.runa_course_drafts(slug,title,summary,body) values (book,'QA Arbeitsbuch','','QA Übungstexte');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,is_workbook)
  values (book,'QA Arbeitsbuch','','QA Übungstexte',
    jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Kapitel',
      'lessons',jsonb_build_array(jsonb_build_object('id',lesson,'title','Übung','text','Text','minutes',null,'exercise','Erste Frage')))),true);
end;
$fixtures$;

set local role authenticated;
do $answers$
declare
  book text := current_setting('runa.workbook_slug');
  lesson uuid := current_setting('runa.workbook_lesson')::uuid;
  digest text := encode(sha256(convert_to('Erste Frage','UTF8')),'hex');
  revision_before uuid;
  answer_id uuid;
  affected integer;
begin
  if has_table_privilege('anon','public.runa_workbook_answers','SELECT')
     or has_table_privilege('service_role','public.runa_workbook_answers','SELECT')
     or has_table_privilege('authenticated','public.runa_workbook_answers','INSERT')
     or has_table_privilege('authenticated','public.runa_workbook_answers','UPDATE')
     or has_function_privilege('anon','public.runa_save_workbook_answer(text,uuid,text,uuid,text)','EXECUTE') then
    raise exception 'Workbook answers have unexpected grants';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workbook_member'),true);
  if public.runa_save_workbook_answer(book,lesson,repeat('a',64),null,'QA') is distinct from false
     or public.runa_save_workbook_answer(book,lesson,digest,null,repeat('a',5001)) is distinct from false
     or public.runa_save_workbook_answer(book,lesson,digest,null,E' \n') is distinct from false then
    raise exception 'Invalid answer or exercise was accepted';
  end if;
  if public.runa_save_workbook_answer(book,lesson,digest,null,'Meine private Antwort') is distinct from true then
    raise exception 'Saving an answer to a current exercise failed';
  end if;
  select id,revision into strict answer_id,revision_before from public.runa_workbook_answers where slug=book;
  if public.runa_save_workbook_answer(book,lesson,digest,null,'Stale create') is distinct from false
     or public.runa_save_workbook_answer(book,lesson,digest,revision_before,'Bearbeitete Antwort') is distinct from true
     or public.runa_save_workbook_answer(book,lesson,digest,revision_before,'Stale edit') is distinct from false then
    raise exception 'Answer revisions do not protect against a stale write';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workbook_other'),true);
  if exists(select 1 from public.runa_workbook_answers where id=answer_id)
     or public.runa_save_workbook_answer(book,lesson,digest,revision_before,'Cross-account edit') is distinct from false then
    raise exception 'Another member could access the private answer';
  end if;
  delete from public.runa_workbook_answers where id=answer_id;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Another member could delete the private answer'; end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workbook_admin'),true);
  if exists(select 1 from public.runa_workbook_answers where id=answer_id) then
    raise exception 'An administrator could read the private answer';
  end if;
  update public.runa_course_publications set visible=false where slug=book;

  perform set_config('request.jwt.claim.sub',current_setting('runa.workbook_member'),true);
  if not exists(select 1 from public.runa_workbook_answers where id=answer_id and answer='Bearbeitete Antwort')
     or public.runa_save_workbook_answer(book,lesson,digest,null,'Unavailable workbook') is distinct from false then
    raise exception 'Withdrawal failed to retain the answer or prevent new edits';
  end if;
  delete from public.runa_workbook_answers where id=answer_id;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'The owner could not delete the answer'; end if;
end;
$answers$;
select 'Workbook answer permissions, validation, conflict handling, withdrawal and deletion passed' as result;
rollback;
