-- Synthetic workbooks, members and answers are removed at rollback.
begin;
do $fixtures$
declare
  member uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  admin uuid := gen_random_uuid();
  book text := gen_random_uuid()::text;
  lesson uuid := gen_random_uuid();
  block uuid := gen_random_uuid();
begin
  perform set_config('runa.table_member',member::text,true);
  perform set_config('runa.table_other',other::text,true);
  perform set_config('runa.table_admin',admin::text,true);
  perform set_config('runa.table_slug',book,true);
  perform set_config('runa.table_lesson',lesson::text,true);
  perform set_config('runa.table_block',block::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
  select id,id||'@example.invalid',now(),false from unnest(array[member,other,admin]) id;
  insert into public.user_roles(user_id,role) values (member,'member'),(other,'member'),(admin,'admin');
  insert into public.runa_course_drafts(slug,title,summary,body) values (book,'QA Arbeitsbuch','','QA Übung');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,is_workbook)
  values (book,'QA Arbeitsbuch','','QA Übung',
    jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Kapitel','lessons',
      jsonb_build_array(jsonb_build_object('id',lesson,'title','Übung','text','Text','blocks',
        jsonb_build_array(jsonb_build_object('id',block,'kind','table','text','Plan',
          'table','{"columns":["Tag","Notiz","Status"],"rows":[["Montag","",""]],"fillable":true,"choices":[[],[],["Offen","Erledigt"]]}'::jsonb)))))),true);
end;
$fixtures$;

set local role authenticated;
do $answers$
declare
  book text := current_setting('runa.table_slug');
  lesson uuid := current_setting('runa.table_lesson')::uuid;
  block uuid := current_setting('runa.table_block')::uuid;
  revision_before uuid;
  revision_after uuid;
  answer_id uuid;
  affected integer;
begin
  if has_table_privilege('anon','public.runa_workbook_table_answers','SELECT')
     or has_table_privilege('service_role','public.runa_workbook_table_answers','SELECT')
     or has_table_privilege('authenticated','public.runa_workbook_table_answers','INSERT')
     or has_table_privilege('authenticated','public.runa_workbook_table_answers','UPDATE')
     or has_function_privilege('anon','public.runa_save_workbook_table_answer(text,uuid,uuid,integer,uuid,jsonb)','EXECUTE') then
    raise exception 'Unexpected private table grants';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.table_member'),true);
  if public.runa_save_workbook_table_answer(book,lesson,block,2,null,'{"0-1":"QA"}') is not null
     or public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"0-0":"Vorgegebene Zelle"}') is not null
     or public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"1-1":"Fehlende Zelle"}') is not null
     or public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"0-2":"Beliebig"}') is not null
     or public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"0-1":5}') is not null
     or public.runa_save_workbook_table_answer(book,lesson,block,1,null,jsonb_build_object('0-1',repeat('x',301))) is not null then
    raise exception 'Invalid version or cell was accepted';
  end if;
  revision_before := public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"0-1":"Meine Notiz","0-2":"Offen"}');
  if revision_before is null then raise exception 'Saving a private table failed'; end if;
  select id into strict answer_id from public.runa_workbook_table_answers where slug=book and revision=revision_before;
  if public.runa_save_workbook_table_answer(book,lesson,block,1,null,'{"0-1":"Stale create"}') is not null then
    raise exception 'Duplicate create was accepted';
  end if;
  revision_after := public.runa_save_workbook_table_answer(book,lesson,block,1,revision_before,'{"0-1":"Neue Notiz"}');
  if revision_after is null or revision_after=revision_before
     or public.runa_save_workbook_table_answer(book,lesson,block,1,revision_before,'{"0-1":"Stale edit"}') is not null then
    raise exception 'Optimistic revision check failed';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.table_other'),true);
  if exists(select 1 from public.runa_workbook_table_answers where id=answer_id)
     or public.runa_save_workbook_table_answer(book,lesson,block,1,revision_after,'{"0-1":"Anderes Konto"}') is not null then
    raise exception 'Another member could read or modify a table answer';
  end if;
  delete from public.runa_workbook_table_answers where id=answer_id;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Another member could delete a private table'; end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.table_admin'),true);
  if exists(select 1 from public.runa_workbook_table_answers where id=answer_id) then
    raise exception 'An administrator could read private table entries';
  end if;
  update public.runa_course_publications set visible=false where slug=book;

  perform set_config('request.jwt.claim.sub',current_setting('runa.table_member'),true);
  if not exists(select 1 from public.runa_workbook_table_answers where id=answer_id and entries->>'0-1'='Neue Notiz')
     or public.runa_save_workbook_table_answer(book,lesson,block,1,revision_after,'{"0-1":"Nicht verfügbar"}') is not null then
    raise exception 'Withdrawal failed to preserve reading or prevent updates';
  end if;
  delete from public.runa_workbook_table_answers where id=answer_id;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'Owner could not delete the private table'; end if;
end;
$answers$;
select 'Workbook table permissions, validation, concurrency, withdrawal and deletion passed' as result;
rollback;
