-- Exercise a shared course start and its order flow with synthetic data.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('81973b81-6c12-4c87-a09d-d071178c1eba','runa-shared-start@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('81973b81-6c12-4c87-a09d-d071178c1eba','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := '81973b81-6c12-4c87-a09d-d071178c1eba';
  course text := '1d5d872c-f607-4214-a24c-ebf3bb948208';
  lesson uuid := 'b39f669a-be88-41f4-a738-762e14b8d93c';
  order_id uuid := '14d4699e-ddf7-4652-a656-1bad0681ccf0';
  day date := (now() at time zone 'Europe/Zurich')::date;
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b39f669a-be88-41f4-a738-762e14b8d93c","title":"Einführung","text":"Privater Inhalt","exercise":"","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
  values (course,'Testkurs gemeinsamer Start','Beschreibung','Geschützter Inhalt',syllabus);
  insert into public.runa_course_access_settings(slug,price_rappen) values (course,2900);
  if public.runa_set_common_course_start(course,null,day-1)
     or not public.runa_set_common_course_start(course,null,day+3)
     or public.runa_set_common_course_start(course,null,day+4)
     or public.runa_set_common_course_start('naturimpuls',null,day+4) then
    raise exception 'Expected date or existing-course protection failed';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if exists(select 1 from public.runa_get_upcoming_course_start(course))
     or public.runa_set_common_course_start(course,day+3,day+4) then
    raise exception 'Member could see unpublished schedule or change it';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Test publication failed'; end if;
  if public.runa_set_course_access_window(course,'runa-shared-start@example.invalid',day,day+1)<>'saved' then
    raise exception 'Timed fixture access failed';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if not exists(select 1 from public.runa_get_upcoming_course_start(course) where starts_on=day+3 and not has_access)
     or not exists(select 1 from public.runa_course_catalog(course) where not can_open)
     or exists(select 1 from public.runa_course_publications where slug=course)
     or public.runa_set_course_lesson(course,lesson,1,true) then
    raise exception 'Course content or future access state was incorrect before the shared start';
  end if;
  if public.runa_request_digital_order(order_id,'course',course,2900,null)<>'requested' then
    raise exception 'Order request before the shared start was blocked by an earlier window';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.runa_resolve_digital_order(order_id,'complete','SYNTHETIC-START')<>'completed' then
    raise exception 'Order could not be confirmed before start';
  end if;
  perform set_config('request.jwt.claim.sub',learner,true);
  if not exists(select 1 from public.runa_get_upcoming_course_start(course) where starts_on=day+3 and has_access)
     or exists(select 1 from public.runa_course_publications where slug=course)
     or public.runa_request_digital_order(gen_random_uuid(),'course',course,2900,null)<>'available' then
    raise exception 'Purchase did not reserve access or a duplicate request was accepted';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_common_course_start(course,day+3,day)
     or public.runa_set_common_course_start(course,day,day+1) then
    raise exception 'Upcoming start could not be adjusted or already started course could be locked again';
  end if;
  perform set_config('request.jwt.claim.sub',learner,true);
  if exists(select 1 from public.runa_get_upcoming_course_start(course))
     or not exists(select 1 from public.runa_course_catalog(course) where can_open)
     or not public.runa_set_course_lesson(course,lesson,1,true) then
    raise exception 'Purchased access did not open at the shared start';
  end if;
end;
$test$;
reset role;
rollback;
