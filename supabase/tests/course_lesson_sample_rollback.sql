-- Test with a synthetic member and course. Changes are rolled back.
begin;
select set_config('runa.course_test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('a5ed72e5-2fc7-4fa7-900d-bd3cc034a115','runa-lesson-sample@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('a5ed72e5-2fc7-4fa7-900d-bd3cc034a115','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.course_test_admin');
  member_id text := 'a5ed72e5-2fc7-4fa7-900d-bd3cc034a115';
  course text := '1751452c-e93c-49c0-a1d7-f3bedaf54314';
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b16d4128-7d81-4b24-8615-07e976b6a5a0","title":"Lektion","text":"Privater Lektionsinhalt","exercise":"Private Übung","minutes":3}]}]';
  sample jsonb := '{"previewTitle":"Erste Einblicke","previewText":"Test-Lektionsprobe"}';
  private_details jsonb := '{"introVideo":"https://example.invalid/private.mp4","linkedWorkbook":"5dcdec13-1ff5-4322-b8c6-e2ef9ef66983"}';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,details)
  values (course,'Probekurs','Beschreibung','Kursinhalt',syllabus,private_details);
  insert into public.runa_course_access_settings(slug,price_rappen,package_only)
  values (course,2900,false);
  if not public.runa_set_course_publication(course,1,true) then
    raise exception 'Could not publish course without a sample';
  end if;

  begin
    update public.runa_course_drafts set details='{"previewTitle":"Unvollständig"}', revision=3 where slug=course;
    raise exception 'Incomplete sample accepted';
  exception when check_violation then null;
  end;
  begin
    update public.runa_course_drafts set details=sample, curriculum=null, revision=3 where slug=course;
    raise exception 'Sample accepted for unstructured material';
  exception when check_violation then null;
  end;
  update public.runa_course_drafts set details=sample || private_details, revision=3 where slug=course;

  perform set_config('request.jwt.claim.sub',member_id,true);
  if (select details from public.runa_course_catalog(course)) is distinct from '{}'::jsonb then
    raise exception 'Unpublished sample or private fields exposed';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_course_publication(course,3,true) then
    raise exception 'Could not publish sample';
  end if;
  if (select version from public.runa_course_publications where slug=course) is distinct from 1 then
    raise exception 'Publishing a sample unexpectedly changed the lesson version';
  end if;

  perform set_config('request.jwt.claim.sub',member_id,true);
  if (select details from public.runa_course_catalog(course) where not can_open) is distinct from sample
    or (select details from public.runa_course_catalog() where slug=course) is distinct from '{}'::jsonb
    or exists (select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Wrong sample, catalogue listing or full course access';
  end if;

  perform set_config('request.jwt.claim.sub','',true);
  if exists(select 1 from public.runa_course_catalog(course)) then
    raise exception 'Sample exposed without a member identity';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  update public.runa_course_drafts set details=private_details, revision=5 where slug=course;
  if not public.runa_set_course_publication(course,5,true) then
    raise exception 'Could not remove published sample';
  end if;
  perform set_config('request.jwt.claim.sub',member_id,true);
  if (select details from public.runa_course_catalog(course)) is distinct from '{}'::jsonb then
    raise exception 'Removed sample still exposed';
  end if;
end;
$test$;
reset role;
rollback;
