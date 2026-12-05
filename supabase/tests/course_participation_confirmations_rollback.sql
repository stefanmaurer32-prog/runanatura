-- Test issuance and access with synthetic accounts, then roll back every fixture write.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('adbad307-369e-488b-9fab-d80d034eb982','runa-participation-a@example.invalid',now(),false),
 ('d8c1a4db-c5de-4548-a328-e6e5fcbec26f','runa-participation-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('adbad307-369e-488b-9fab-d80d034eb982','member'),
 ('d8c1a4db-c5de-4548-a328-e6e5fcbec26f','member');
insert into public.profiles(id,first_name,last_name) values
 ('adbad307-369e-488b-9fab-d80d034eb982','Mara','Muster'),
 ('d8c1a4db-c5de-4548-a328-e6e5fcbec26f','Luca','Muster')
 on conflict (id) do update set first_name=excluded.first_name,last_name=excluded.last_name;

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'adbad307-369e-488b-9fab-d80d034eb982';
  other text := 'd8c1a4db-c5de-4548-a328-e6e5fcbec26f';
  course text := '1a470045-e0d2-4bcc-bce7-c0b2bd84fcd8';
  first_lesson uuid := '994fd501-196b-4fd3-8a25-4bc1b31cb973';
  second_lesson uuid := 'af6e4286-ccff-4faf-94e0-e9b3a7553ed4';
  issued uuid;
  issued_revision uuid;
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"994fd501-196b-4fd3-8a25-4bc1b31cb973","title":"Eins","text":"Einführung","exercise":"","minutes":3},
    {"id":"af6e4286-ccff-4faf-94e0-e9b3a7553ed4","title":"Zwei","text":"Abschluss","exercise":"","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum)
  values (course,'Testkurs Teilnahme','Beschreibung','Geschützter Inhalt',syllabus);
  insert into public.runa_course_access_settings(slug,price_rappen) values (course,2900);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Test publication failed'; end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if public.runa_issue_course_participation(course,1,'Mara Muster') is not null then
    raise exception 'Confirmation before access';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_grant_course(course,'runa-participation-a@example.invalid') then
    raise exception 'Test access grant failed';
  end if;
  perform set_config('request.jwt.claim.sub',learner,true);
  if not public.runa_set_course_lesson(course,first_lesson,1,true) then raise exception 'First completion failed'; end if;
  if public.runa_issue_course_participation(course,1,'Mara Muster') is not null then
    raise exception 'Confirmation before all lessons were complete';
  end if;
  if not public.runa_set_course_lesson(course,second_lesson,1,true) then raise exception 'Second completion failed'; end if;
  if public.runa_issue_course_participation(course,1,'Abweichender Name') is not null
     or public.runa_issue_course_participation(course,2,'Mara Muster') is not null then
    raise exception 'Wrong profile name or version accepted';
  end if;

  issued := public.runa_issue_course_participation(course,1,'Mara Muster');
  if issued is null or not exists (
    select 1 from public.runa_course_participation_confirmations
    where id=issued and course_title='Testkurs Teilnahme' and participant_name='Mara Muster'
      and course_version=1 and lesson_count=2 and issued_at is not null
  ) or public.runa_issue_course_participation(course,1,'Mara Muster') is distinct from issued then
    raise exception 'Wrong issuance or duplicate document';
  end if;

  perform set_config('request.jwt.claim.sub',other,true);
  if exists(select 1 from public.runa_course_participation_confirmations where id=issued)
     or public.runa_issue_course_participation(course,1,'Luca Muster') is not null then
    raise exception 'Confirmation visible from another account';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if exists(select 1 from public.runa_course_participation_confirmations where id=issued) then
    raise exception 'Confirmation was visible in an admin account';
  end if;
  update public.runa_course_drafts set curriculum=jsonb_set(syllabus,'{0,lessons,1,text}','"Erweiterter Abschluss"'), revision=3
  where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Revised publication failed'; end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if public.runa_issue_course_participation(course,2,'Mara Muster') is not null
     or not public.runa_set_course_lesson(course,second_lesson,2,true) then
    raise exception 'Revised lesson did not require completion';
  end if;
  issued_revision := public.runa_issue_course_participation(course,2,'Mara Muster');
  if issued_revision is null or issued_revision=issued then
    raise exception 'Newly completed version did not get a separate confirmation';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_course_publication(course,4,false) then raise exception 'Hide action failed'; end if;
  perform set_config('request.jwt.claim.sub',learner,true);
  if exists(select 1 from public.runa_course_publications where slug=course)
     or not exists(select 1 from public.runa_course_participation_confirmations where id=issued)
     or public.runa_issue_course_participation(course,1,'Mara Muster') is distinct from issued then
    raise exception 'Existing confirmation unavailable after course was hidden';
  end if;
end;
$test$;
reset role;
rollback;
