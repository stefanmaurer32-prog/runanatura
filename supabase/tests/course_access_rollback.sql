-- All test changes are rolled back.
begin;
select set_config('runa.course_test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('545c20f2-1adb-4069-a79c-c70fea17e89c','runa-course-paket@example.invalid',now(),false),
 ('aeaa5408-43e1-4320-8f95-189ea69c78a2','runa-course-einzeln@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('545c20f2-1adb-4069-a79c-c70fea17e89c','member'),
 ('aeaa5408-43e1-4320-8f95-189ea69c78a2','member');

set local role authenticated;
do $tests$
declare
  pack uuid := '82b53abb-6ee7-4366-becb-d47c734e71ac';
  bundle text := 'a60a6350-37cc-4669-b2ad-604dade0f5cc';
  separate text := '1517eeac-63dd-4a08-84d6-19ff7288b11d';
  open_course text := 'f532c28c-edad-4b1b-8762-193681a33879';
  draft_course text := 'fc48285e-ffb1-4421-b3d9-3e69abb99da0';
  lesson uuid := 'b16d4128-7d81-4b24-8615-07e976b6a5a0';
  buyer text := 'aeaa5408-43e1-4320-8f95-189ea69c78a2';
  subscriber text := '545c20f2-1adb-4069-a79c-c70fea17e89c';
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b16d4128-7d81-4b24-8615-07e976b6a5a0","title":"Lektion","text":"Vertraulicher Testinhalt",
    "exercise":"Vertrauliche Übung","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.course_test_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum) values
    (bundle,'Paketkurs','Paketbeschreibung','Privater Pakettext',syllabus),
    (separate,'Einzelkurs','Einzelbeschreibung','Privater Einzeltext',syllabus),
    (open_course,'Kostenloses Material','','Offener Text',null),
    (draft_course,'Ein Entwurf','','Nicht veröffentlichter Text',null);
  insert into public.runa_course_access_settings(slug,price_rappen,package_only) values
    (bundle,0,true),(separate,2900,false);
  insert into public.runa_membership_packages(id,name,billing_period) values(pack,'Rollback Kursabo','monat');
  update public.runa_membership_packages set listed=true where id=pack;
  insert into public.runa_membership_courses(package_id,slug) values(pack,bundle),(pack,separate),(pack,draft_course);
  if not public.runa_set_course_publication(bundle,1,true)
    or not public.runa_set_course_publication(separate,1,true)
    or not public.runa_set_course_publication(open_course,1,true) then
    raise exception 'Test publication failed';
  end if;

  perform set_config('request.jwt.claim.sub',buyer,true);
  if public.runa_community_access() is distinct from true then raise exception 'Missing test member'; end if;
  if exists (select 1 from public.runa_course_publications where slug in (bundle,separate))
    or not exists (select 1 from public.runa_course_publications where slug=open_course)
    or public.runa_set_course_lesson(bundle,lesson,1,true)
    or public.runa_grant_course(separate,'runa-course-einzeln@example.invalid') then
    raise exception 'Locked course or progress exposed';
  end if;
  if not exists (select 1 from public.runa_course_catalog(bundle)
       where not can_open and summary='Paketbeschreibung' and package_names=array['Rollback Kursabo'])
    or exists (select 1 from public.runa_course_catalog(draft_course)) then
    raise exception 'Catalogue did not show the offer or leaked the draft';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.course_test_admin'),true);
  if not public.runa_grant_course(separate,'runa-course-einzeln@example.invalid')
    or not public.runa_assign_membership(pack,'runa-course-paket@example.invalid',now()+interval '1 day') then
    raise exception 'Admin could not grant a single course or package';
  end if;
  perform set_config('request.jwt.claim.sub',buyer,true);
  if not exists (select 1 from public.runa_course_publications where slug=separate)
    or exists (select 1 from public.runa_course_publications where slug=bundle) then
    raise exception 'Wrong single-course access';
  end if;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if (select count(*) from public.runa_course_publications where slug in (bundle,separate)) <> 2
    or not public.runa_set_course_lesson(bundle,lesson,1,true) then
    raise exception 'Package access or progress failed';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.course_test_admin'),true);
  update public.runa_membership_assignments set revoked_at=now() where package_id=pack and user_id=subscriber::uuid;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if exists (select 1 from public.runa_course_publications where slug in (bundle,separate))
    or exists (select 1 from public.runa_completed_course_lessons(bundle))
    or public.runa_set_course_lesson(bundle,lesson,1,false) then
    raise exception 'Revocation did not close lessons and progress operations';
  end if;
  perform set_config('request.jwt.claim.sub',buyer,true);
  if not exists (select 1 from public.runa_course_publications where slug=separate) then
    raise exception 'Revoking a package affected an independent course grant';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.course_test_admin'),true);
  if not public.runa_assign_membership(pack,'runa-course-paket@example.invalid',now()+interval '1 day') then
    raise exception 'Could not restore the package';
  end if;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if not exists(select 1 from public.runa_completed_course_lessons(bundle) where lesson_id=lesson) then
    raise exception 'Reactivating the package did not restore the saved progress';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as course_access_rollback, booking_mode from public.booking_security_settings where id=1;
