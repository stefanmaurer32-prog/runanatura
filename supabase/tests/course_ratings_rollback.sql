-- Check private course ratings and the aggregate administration report using synthetic records.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('bc82fca8-48d8-4735-9edf-178195d6f7fb','runa-course-rating-a@example.invalid',now(),false),
 ('89cad090-95ef-4500-8fb4-92bb7a1095a9','runa-course-rating-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('bc82fca8-48d8-4735-9edf-178195d6f7fb','member'),
 ('89cad090-95ef-4500-8fb4-92bb7a1095a9','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'bc82fca8-48d8-4735-9edf-178195d6f7fb';
  other text := '89cad090-95ef-4500-8fb4-92bb7a1095a9';
  course text := '966e9a6c-57f0-40d0-996b-ae659e17280a';
  first_lesson uuid := '80363d05-de09-4ab0-a8d4-24917556edf5';
  second_lesson uuid := '5919c29a-318b-49e9-a7b5-7f9dcd0ab84a';
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"80363d05-de09-4ab0-a8d4-24917556edf5","title":"Start","text":"Inhalt","exercise":"","minutes":3},
    {"id":"5919c29a-318b-49e9-a7b5-7f9dcd0ab84a","title":"Schluss","text":"Inhalt","exercise":"","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
  values (course,'Test Kursbewertung','Beschreibung','Privater Inhalt',syllabus);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Test publication failed'; end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if not public.runa_set_course_lesson(course,first_lesson,1,true) then raise exception 'First completion failed'; end if;
  if public.runa_save_course_rating(course,1,5) then raise exception 'Incomplete course accepted a rating'; end if;
  if not public.runa_set_course_lesson(course,second_lesson,1,true) then raise exception 'Second completion failed'; end if;
  if public.runa_save_course_rating(course,1,6) or public.runa_save_course_rating(course,2,5) then
    raise exception 'Invalid rating or edition accepted';
  end if;
  if not public.runa_save_course_rating(course,1,5) or not public.runa_save_course_rating(course,1,4) then
    raise exception 'Rating save or update failed';
  end if;
  if (select rating from public.runa_course_ratings where slug=course) is distinct from 4 then
    raise exception 'Expected one updated rating';
  end if;

  perform set_config('request.jwt.claim.sub',other,true);
  if exists(select 1 from public.runa_course_ratings where slug=course) then
    raise exception 'Another member could read the rating';
  end if;
  begin
    perform public.runa_admin_course_rating_summary(course,1);
    raise exception 'A member could read the administration report';
  exception when insufficient_privilege then null;
  end;
  if not public.runa_set_course_lesson(course,first_lesson,1,true)
     or not public.runa_set_course_lesson(course,second_lesson,1,true)
     or not public.runa_save_course_rating(course,1,5) then raise exception 'Second rating failed'; end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if exists(select 1 from public.runa_course_ratings where slug=course)
     or (select total from public.runa_admin_course_rating_summary(course,1) where rating=4) is distinct from 1
     or (select total from public.runa_admin_course_rating_summary(course,1) where rating=5) is distinct from 1 then
    raise exception 'Summary counts or individual rating privacy failed';
  end if;

  update public.runa_course_drafts set curriculum=jsonb_set(syllabus,'{0,lessons,1,text}','"Erweiterter Schluss"'),revision=3
  where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'New publication failed'; end if;
  if exists(select 1 from public.runa_admin_course_rating_summary(course,1))
     or exists(select 1 from public.runa_admin_course_rating_summary(course,2)) then
    raise exception 'Ratings from an older version appeared in the current report';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if public.runa_save_course_rating(course,2,3) then raise exception 'Revised lesson did not require completion'; end if;
  if not public.runa_set_course_lesson(course,second_lesson,2,true) or not public.runa_save_course_rating(course,2,3) then
    raise exception 'Rating updated to the current version failed';
  end if;
  if (select course_version from public.runa_course_ratings where slug=course) is distinct from 2 then
    raise exception 'Expected a single rating for the latest version';
  end if;
  delete from public.runa_course_ratings where slug=course;
  if exists(select 1 from public.runa_course_ratings where slug=course) then
    raise exception 'Own rating could not be removed';
  end if;
  perform set_config('request.jwt.claim.sub',other,true);
  if not exists(select 1 from public.runa_course_ratings where slug=course and rating=5 and course_version=1) then
    raise exception 'Another member lost their rating';
  end if;
end;
$test$;
reset role;
rollback;
