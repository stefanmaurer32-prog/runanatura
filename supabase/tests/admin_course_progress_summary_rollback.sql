-- Synthetic accounts and course progress are discarded at rollback.
begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  finished_id uuid := gen_random_uuid();
  partial_id uuid := gen_random_uuid();
  stale_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  course text := gen_random_uuid()::text;
  hidden_course text := gen_random_uuid()::text;
  first_lesson uuid := gen_random_uuid();
  second_lesson uuid := gen_random_uuid();
  curriculum jsonb;
begin
  perform set_config('runa.qa_progress_admin',admin_id::text,true);
  perform set_config('runa.qa_progress_member',finished_id::text,true);
  perform set_config('runa.qa_progress_course',course,true);
  perform set_config('runa.qa_progress_hidden',hidden_course,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
  select id,id||'@example.invalid',case when id=pending_id then null else now() end,false
  from unnest(array[admin_id,finished_id,partial_id,stale_id,pending_id]) id;
  insert into public.user_roles(user_id,role)
  values (admin_id,'admin'),(finished_id,'member'),(partial_id,'member'),(stale_id,'member'),(pending_id,'member');
  curriculum := jsonb_build_array(jsonb_build_object('title','Kapitel','id',gen_random_uuid(),'lessons',
    jsonb_build_array(
      jsonb_build_object('id',first_lesson,'title','Erste Lektion','text','Inhalt','exercise','','minutes',null),
      jsonb_build_object('id',second_lesson,'title','Zweite Lektion','text','Inhalt','exercise','','minutes',null)
    )));
  insert into public.runa_course_drafts(slug,title,summary,body)
  values (course,'QA Kurs','','Inhalt'), (hidden_course,'QA verborgener Kurs','','Inhalt');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,visible,version)
  values (course,'QA Kurs','','Inhalt',curriculum,true,2),
    (hidden_course,'QA verborgener Kurs','','Inhalt',curriculum,false,1);
  insert into public.runa_course_lesson_progress(user_id,slug,lesson_id,content_hash)
  values
    (finished_id,course,first_lesson,public.runa_course_lesson_hash(curriculum,first_lesson)),
    (finished_id,course,second_lesson,public.runa_course_lesson_hash(curriculum,second_lesson)),
    (partial_id,course,first_lesson,public.runa_course_lesson_hash(curriculum,first_lesson)),
    (stale_id,course,second_lesson,repeat('0',64)),
    (admin_id,course,second_lesson,public.runa_course_lesson_hash(curriculum,second_lesson)),
    (pending_id,course,first_lesson,public.runa_course_lesson_hash(curriculum,first_lesson));
end;
$fixtures$;

set local role authenticated;
do $checks$
declare
  course text := current_setting('runa.qa_progress_course');
  result jsonb;
begin
  if has_function_privilege('anon','public.runa_admin_course_progress_summary(text)','EXECUTE')
    or has_function_privilege('service_role','public.runa_admin_course_progress_summary(text)','EXECUTE') then
    raise exception 'Unexpected progress summary grant';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_progress_member'),true);
  begin
    perform public.runa_admin_course_progress_summary(course);
    raise exception 'Member could read administrative progress statistics';
  exception when insufficient_privilege then
    null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.qa_progress_admin'),true);
  result := public.runa_admin_course_progress_summary(course);
  if result is null
    or result->>'version' is distinct from '2'
    or result->>'members_with_completions' is distinct from '2'
    or result->>'members_finished' is distinct from '1'
    or jsonb_array_length(result->'lessons') is distinct from 2
    or result#>>'{lessons,0,title}' is distinct from 'Erste Lektion'
    or result#>>'{lessons,0,completed}' is distinct from '2'
    or result#>>'{lessons,1,completed}' is distinct from '1' then
    raise exception 'Unexpected progress summary: %', result;
  end if;
  if public.runa_admin_course_progress_summary(current_setting('runa.qa_progress_hidden')) is not null then
    raise exception 'Hidden course returned progress statistics';
  end if;
end;
$checks$;
rollback;
