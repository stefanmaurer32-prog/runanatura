-- Test befristete Einzelfreischaltungen with synthetic members. Every write rolls back.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('c329b2f0-c074-4857-88e2-86d9b1290abd','runa-timed-access-a@example.invalid',now(),false),
 ('9ccd1009-f277-497c-96f2-57c00d8a66ac','runa-timed-access-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('c329b2f0-c074-4857-88e2-86d9b1290abd','member'),
 ('9ccd1009-f277-497c-96f2-57c00d8a66ac','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'c329b2f0-c074-4857-88e2-86d9b1290abd';
  other text := '9ccd1009-f277-497c-96f2-57c00d8a66ac';
  course text := '8d1fea15-03bb-421b-ae3e-e7d892cc47bc';
  lesson uuid := 'b39f669a-be88-41f4-a738-762e14b8d93c';
  day date := (now() at time zone 'Europe/Zurich')::date;
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b39f669a-be88-41f4-a738-762e14b8d93c","title":"Einführung","text":"Kursinhalt","exercise":"","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
  values (course,'Testkurs Zugang','Beschreibung','Geschützter Inhalt',syllabus);
  insert into public.runa_course_access_settings(slug,price_rappen) values (course,2900);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Test publication failed'; end if;

  if public.runa_set_course_access_window(course,'runa-timed-access-a@example.invalid',day+2,day+1)<>'dates'
     or public.runa_set_course_access_window(course,'runa-timed-access-a@example.invalid',day-2,day-1)<>'dates'
     or public.runa_set_course_access_window(course,'missing@example.invalid',day,day)<>'member'
     or public.runa_set_course_access_window(course,'runa-timed-access-a@example.invalid',day+1,day+2)<>'saved' then
    raise exception 'Invalid period, unknown account or scheduled grant mishandled';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if public.runa_set_course_access_window(course,'runa-timed-access-a@example.invalid',day,day)<>'unavailable'
     or not exists(select 1 from public.runa_course_access_windows where slug=course and starts_on=day+1)
     or exists(select 1 from public.runa_course_publications where slug=course)
     or not exists(select 1 from public.runa_course_catalog(course) where not can_open) then
    raise exception 'Scheduled window or member separation mishandled';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.runa_set_course_access_window(course,'runa-timed-access-a@example.invalid',day,day)<>'saved'
     or (select count(*) from public.runa_course_access_windows where slug=course)<>1 then
    raise exception 'Single-day access could not replace the future window';
  end if;
  perform set_config('request.jwt.claim.sub',learner,true);
  if not exists(select 1 from public.runa_course_publications where slug=course)
     or not exists(select 1 from public.runa_course_catalog(course) where can_open)
     or not public.runa_set_course_lesson(course,lesson,1,true) then
    raise exception 'Active window did not grant course access';
  end if;

  perform set_config('request.jwt.claim.sub',other,true);
  if exists(select 1 from public.runa_course_access_windows where slug=course)
     or exists(select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Another member received access or read the window';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  update public.runa_course_access_settings set price_rappen=0,package_only=true where slug=course;
  if public.runa_set_course_access_window(course,'runa-timed-access-b@example.invalid',day,day)<>'saved' then
    raise exception 'Package-only course could not receive an explicit window';
  end if;
  perform set_config('request.jwt.claim.sub',other,true);
  if not exists(select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Explicit window did not open the package-only course';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  delete from public.runa_course_access_windows where slug=course and user_id=other::uuid;
  perform set_config('request.jwt.claim.sub',other,true);
  if exists(select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Revocation did not close the explicit window';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  update public.runa_course_access_settings set price_rappen=2900,package_only=false where slug=course;
end;
$test$;
reset role;

-- Simulate the next day for this fixture without changing the database clock.
update public.runa_course_access_windows
  set starts_on=(now() at time zone 'Europe/Zurich')::date-1,ends_on=(now() at time zone 'Europe/Zurich')::date-1
  where slug='8d1fea15-03bb-421b-ae3e-e7d892cc47bc';

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'c329b2f0-c074-4857-88e2-86d9b1290abd';
  course text := '8d1fea15-03bb-421b-ae3e-e7d892cc47bc';
  order_id uuid := 'e31e6146-3751-405e-ad60-2b632276836b';
  lesson uuid := 'b39f669a-be88-41f4-a738-762e14b8d93c';
begin
  perform set_config('request.jwt.claim.sub',learner,true);
  if exists(select 1 from public.runa_course_publications where slug=course)
     or exists(select 1 from public.runa_completed_course_lessons(course))
     or public.runa_set_course_lesson(course,lesson,1,true)
     or public.runa_request_digital_order(order_id,'course',course,2900,null)<>'requested' then
    raise exception 'Expired access or the subsequent purchase was incorrect';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.runa_resolve_digital_order(order_id,'complete','SYNTHETIC-WINDOW')<>'completed' then
    raise exception 'Permanent access could not be purchased after the window';
  end if;
  delete from public.runa_course_access_windows where slug=course and user_id=learner::uuid;
  perform set_config('request.jwt.claim.sub',learner,true);
  if not exists(select 1 from public.runa_course_publications where slug=course)
     or not exists(select 1 from public.runa_completed_course_lessons(course) where lesson_id=lesson) then
    raise exception 'Purchased access or saved progress was lost';
  end if;
end;
$test$;
reset role;
rollback;
