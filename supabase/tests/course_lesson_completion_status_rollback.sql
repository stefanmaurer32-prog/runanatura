-- Synthetic accounts, course content and completion marks are discarded at rollback.
begin;
do $fixtures$
declare
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  course text := gen_random_uuid()::text;
  same_id uuid := gen_random_uuid();
  changed_id uuid := gen_random_uuid();
  removed_id uuid := gen_random_uuid();
  fresh_id uuid := gen_random_uuid();
  same_lesson jsonb := jsonb_build_object('id',same_id,'title','Gleich','text','Inhalt','minutes',null,'exercise','');
  old_lesson jsonb := jsonb_build_object('id',changed_id,'title','Vorher','text','Inhalt','minutes',null,'exercise','');
  old_curriculum jsonb;
  current_curriculum jsonb;
begin
  perform set_config('runa.qa_status_member',member_id::text,true);
  perform set_config('runa.qa_status_other',other_id::text,true);
  perform set_config('runa.qa_status_admin',admin_id::text,true);
  perform set_config('runa.qa_status_course',course,true);
  perform set_config('runa.qa_status_same',same_id::text,true);
  perform set_config('runa.qa_status_changed',changed_id::text,true);
  perform set_config('runa.qa_status_fresh',fresh_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
  select id,id||'@example.invalid',now(),false from unnest(array[member_id,other_id,admin_id]) id;
  insert into public.user_roles(user_id,role) values (member_id,'member'),(other_id,'member'),(admin_id,'admin');

  old_curriculum := jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Kapitel','lessons',
    jsonb_build_array(same_lesson, old_lesson, jsonb_build_object('id',removed_id,'title','Entfernt'))));
  current_curriculum := jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Neues Kapitel','lessons',
    jsonb_build_array(old_lesson || jsonb_build_object('title','Nachher'), same_lesson,
      jsonb_build_object('id',fresh_id,'title','Neu','text','Inhalt','minutes',null,'exercise',''))));
  insert into public.runa_course_drafts(slug,title,summary,body) values (course,'QA Kurs','','Inhalt');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,visible,version)
  values (course,'QA Kurs','','Inhalt',current_curriculum,true,2);
  insert into public.runa_course_lesson_progress(user_id,slug,lesson_id,content_hash)
  select member_id,course,id,public.runa_course_lesson_hash(old_curriculum,id)
  from unnest(array[same_id,changed_id,removed_id]) id;
  insert into public.runa_course_lesson_progress(user_id,slug,lesson_id,content_hash)
  values (other_id,course,fresh_id,public.runa_course_lesson_hash(current_curriculum,fresh_id));
end;
$fixtures$;

set local role authenticated;
do $checks$
declare
  course text := current_setting('runa.qa_status_course');
  same_id uuid := current_setting('runa.qa_status_same')::uuid;
  changed_id uuid := current_setting('runa.qa_status_changed')::uuid;
  fresh_id uuid := current_setting('runa.qa_status_fresh')::uuid;
  actual jsonb;
begin
  if has_function_privilege('anon','public.runa_course_lesson_completion_status(text,integer)','EXECUTE') then
    raise exception 'Anonymous role could call lesson progress';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_status_member'),true);
  select jsonb_object_agg(lesson_id::text,completed) into actual
  from public.runa_course_lesson_completion_status(course,2);
  if actual is distinct from jsonb_build_object(same_id::text,true,changed_id::text,false) then
    raise exception 'Incorrect lesson status for member: %', actual;
  end if;
  if exists(select 1 from public.runa_course_lesson_completion_status(course,1)) then
    raise exception 'An outdated publication version returned progress';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_status_other'),true);
  select jsonb_object_agg(lesson_id::text,completed) into actual
  from public.runa_course_lesson_completion_status(course,2);
  if actual is distinct from jsonb_build_object(fresh_id::text,true) then
    raise exception 'Another member received completion marks from the shared course: %', actual;
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_status_admin'),true);
  if exists(select 1 from public.runa_course_lesson_completion_status(course,2)) then
    raise exception 'An administrator received personal completion marks';
  end if;
  update public.runa_course_publications set visible=false where slug=course;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_status_member'),true);
  if exists(select 1 from public.runa_course_lesson_completion_status(course,2)) then
    raise exception 'A hidden publication returned completion marks';
  end if;
end;
$checks$;
rollback;
