-- Exercise the administration view with synthetic participants. The fixture rolls back.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('b2b25b0a-b6f8-412b-a62c-7b2ac7b2c88a','runa-participant-a@example.invalid',now(),false),
 ('82456273-ffde-451a-ac58-3e2e8302f018','runa-participant-b@example.invalid',now(),false),
 ('5314f89c-53d8-4aaa-9c94-6d1e4ec8b548','runa-participant-c@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('b2b25b0a-b6f8-412b-a62c-7b2ac7b2c88a','member'),
 ('82456273-ffde-451a-ac58-3e2e8302f018','member'),
 ('5314f89c-53d8-4aaa-9c94-6d1e4ec8b548','member');
insert into public.profiles(id,first_name,last_name) values
 ('b2b25b0a-b6f8-412b-a62c-7b2ac7b2c88a','Anna','Muster'),
 ('82456273-ffde-451a-ac58-3e2e8302f018','Luca','Muster')
on conflict (id) do update set first_name=excluded.first_name,last_name=excluded.last_name;

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'b2b25b0a-b6f8-412b-a62c-7b2ac7b2c88a';
  other text := '82456273-ffde-451a-ac58-3e2e8302f018';
  course text := '087fa528-8126-4f27-afbc-7d86891a7375';
  lesson uuid := 'b39f669a-be88-41f4-a738-762e14b8d93c';
  next_lesson uuid := '9e63c271-5b98-453c-a8b3-4ec5bbd6e839';
  pak uuid := '763347b7-6706-4553-a369-b8c1f3fc79b9';
  day date := (now() at time zone 'Europe/Zurich')::date;
  result jsonb;
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b39f669a-be88-41f4-a738-762e14b8d93c","title":"Lektion","text":"Privater Lerninhalt","exercise":"","minutes":3}]},
    {"id":"9a240168-922b-41a3-ae51-f6877149b7c0","title":"Vertiefung","lessons":[
    {"id":"9e63c271-5b98-453c-a8b3-4ec5bbd6e839","title":"Zweite Lektion","text":"Weiterer Lerninhalt","exercise":"","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
  values(course,'Testkurs Übersicht','Kurzbeschreibung','Privater Lerninhalt',syllabus);
  insert into public.runa_course_access_settings(slug,price_rappen) values(course,2900);
  if not public.runa_set_course_publication(course,1,true)
     or not public.runa_grant_course(course,'runa-participant-a@example.invalid')
     or public.runa_set_course_access_window(course,'runa-participant-b@example.invalid',day+1,day+2)<>'saved' then
    raise exception 'Course or grant fixture failed';
  end if;
  insert into public.runa_membership_packages(id,name,billing_period) values(pak,'Testpaket Übersicht','monat');
  update public.runa_membership_packages set listed=true where id=pak;
  insert into public.runa_membership_courses(package_id,slug) values(pak,course);
  if not public.runa_assign_membership(pak,'runa-participant-a@example.invalid',now()+interval '1 day') then
    raise exception 'Membership fixture failed';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if not public.runa_set_course_lesson(course,lesson,1,true) then raise exception 'Lesson completion failed'; end if;
  if not public.runa_set_course_lesson(course,next_lesson,1,true) then raise exception 'Second lesson completion failed'; end if;
  begin
    perform public.runa_admin_course_participants(course,'','alle',1);
    raise exception 'Participant report accessible to a member';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  result := public.runa_admin_course_participants(course,'','alle',1);
  if result->>'total' is distinct from '2'
     or result->>'lesson_count' is distinct from '2'
     or result#>>'{participants,0,name}' is distinct from 'Anna Muster'
     or result#>>'{participants,0,completed}' is distinct from '2'
     or result#>'{participants,0,completed_lessons}' is distinct from jsonb_build_array(lesson,next_lesson)
     or result#>>'{lessons,0,title}' is distinct from 'Lektion'
     or result#>>'{lessons,0,chapter}' is distinct from 'Kapitel'
     or result#>>'{lessons,1,id}' is distinct from next_lesson::text
     or result#>>'{lessons,1,chapter}' is distinct from 'Vertiefung'
     or result#>'{participants,0,sources}' is distinct from '["individual","package"]'::jsonb
     or result#>>'{participants,1,name}' is distinct from 'Luca Muster'
     or result#>>'{participants,1,completed}' is distinct from '0'
     or result#>'{participants,1,completed_lessons}' is distinct from '[]'::jsonb
     or result#>'{participants,1,sources}' is distinct from '["scheduled_window"]'::jsonb
     or result::text like '%Privater Lerninhalt%' or result::text like '%Weiterer Lerninhalt%' then
    raise exception 'Wrong participants, status or exposure of source content';
  end if;
  if (public.runa_admin_course_participants(course,'muster ANNA','abgeschlossen',1)->>'total') is distinct from '1'
     or (public.runa_admin_course_participants(course,'participant-b','offen',1)->>'total') is distinct from '1'
     or (public.runa_admin_course_participants(course,'participant-b','abgeschlossen',1)->>'total') is distinct from '0'
     or (public.runa_admin_course_participants(course,'','alle',2)->'participants') is distinct from '[]'::jsonb then
    raise exception 'Participant filters or paging failed';
  end if;

  update public.runa_course_drafts set curriculum=jsonb_set(syllabus,'{0,lessons,0,text}','"Überarbeitet"'),revision=3 where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Revised publication failed'; end if;
  result := public.runa_admin_course_participants(course,'Anna','offen',1);
  if result->>'version' is distinct from '2' or result#>>'{participants,0,completed}' is distinct from '1'
    or result#>'{participants,0,completed_lessons}' is distinct from jsonb_build_array(next_lesson) then
    raise exception 'Previous lesson edition incorrectly counted';
  end if;
end;
$test$;
reset role;
rollback;
