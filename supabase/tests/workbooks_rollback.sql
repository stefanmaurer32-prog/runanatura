-- Every write, including the test orders, is rolled back.
begin;
select set_config('runa.workbook_test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true);

insert into auth.users (id,email,email_confirmed_at,is_anonymous) values
  ('293e3642-3345-4591-ab0c-908990406e5e','runa-workbook-buyer@example.invalid',now(),false),
  ('340cf4d7-9f0b-4a48-95c6-c8c4950cd03d','runa-workbook-subscriber@example.invalid',now(),false);
insert into public.user_roles (user_id,role) values
  ('293e3642-3345-4591-ab0c-908990406e5e','member'),
  ('340cf4d7-9f0b-4a48-95c6-c8c4950cd03d','member');

set local role authenticated;
do $workbook_tests$
declare
  admin text := current_setting('runa.workbook_test_admin');
  buyer text := '293e3642-3345-4591-ab0c-908990406e5e';
  subscriber text := '340cf4d7-9f0b-4a48-95c6-c8c4950cd03d';
  workbook text := gen_random_uuid()::text;
  course text := gen_random_uuid()::text;
  package uuid := gen_random_uuid();
  order_id uuid := gen_random_uuid();
  workbook_curriculum jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b16d4128-7d81-4b24-8615-07e976b6a5a0","title":"Lektion","text":"Geschützter Inhalt",
     "exercise":"Schreibe deinen nächsten Schritt auf.","minutes":3}]}]';
begin
  perform set_config('request.jwt.claim.sub',admin,true);
  if not public.is_admin() then raise exception 'Missing test administrator'; end if;

  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook) values
    (workbook,'Arbeitsbuch','Kurzbeschreibung','Geschützter Arbeitsbuchtext',jsonb_set(workbook_curriculum,'{0,lessons,0,exercise}','""'),true),
    (course,'Bestehendes Kursformat','','Kursskript',workbook_curriculum,false);
  if public.runa_set_course_publication(workbook,1,true) then
    raise exception 'Workbook published without an exercise';
  end if;
  update public.runa_course_drafts set curriculum=workbook_curriculum,revision=2 where slug=workbook;
  if not public.runa_set_course_publication(workbook,2,true)
    or not public.runa_set_course_publication(course,1,true) then raise exception 'Publication failed'; end if;
  insert into public.runa_course_access_settings(slug,price_rappen,package_only) values (workbook,2700,false);
  insert into public.runa_membership_packages(id,name,billing_period) values (package,'Rollback Arbeitsbuchpaket','monat');
  update public.runa_membership_packages set listed=true where id=package;
  insert into public.runa_membership_courses(package_id,slug) values(package,workbook);

  perform set_config('request.jwt.claim.sub',buyer,true);
  if not exists(select 1 from public.runa_course_catalog(workbook) where is_workbook and is_course
      and not can_open and price_rappen=2700 and package_names=array['Rollback Arbeitsbuchpaket'])
    or not exists(select 1 from public.runa_course_catalog(course) where is_course and not is_workbook and can_open)
    or exists(select 1 from public.runa_course_publications where slug=workbook)
    or has_function_privilege('anon','public.runa_course_catalog(text)','execute') then
    raise exception 'Catalogue metadata or workbook content access are incorrect';
  end if;
  if public.runa_request_digital_order(order_id,'course',workbook,2700,null)<>'requested' then
    raise exception 'The existing order flow did not accept the workbook';
  end if;
  if exists(select 1 from public.runa_course_publications where slug=workbook) then
    raise exception 'An unconfirmed order opened the workbook';
  end if;

  perform set_config('request.jwt.claim.sub',admin,true);
  if public.runa_resolve_digital_order(order_id,'complete','WORKBOOK-ROLLBACK')<>'completed'
    or not public.runa_assign_membership(package,'runa-workbook-subscriber@example.invalid',now()+interval '1 day') then
    raise exception 'Workbook order or package assignment failed';
  end if;

  perform set_config('request.jwt.claim.sub',buyer,true);
  if not exists(select 1 from public.runa_course_publications where slug=workbook and is_workbook) then
    raise exception 'An individually unlocked workbook could not open';
  end if;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if not exists(select 1 from public.runa_course_publications where slug=workbook and is_workbook) then
    raise exception 'A workbook included in an active package could not open';
  end if;

  perform set_config('request.jwt.claim.sub',admin,true);
  update public.runa_course_drafts set is_workbook=false,revision=4 where slug=workbook;
  if not exists(select 1 from public.runa_course_publications where slug=workbook and is_workbook and version=1) then
    raise exception 'Changing a draft leaked to the publication';
  end if;
  if not public.runa_set_course_publication(workbook,4,true) then raise exception 'Format change was not published'; end if;
  if not exists(select 1 from public.runa_course_publications where slug=workbook and not is_workbook and version=2) then
    raise exception 'Format change did not advance the publication';
  end if;
  if not public.runa_set_course_publication(workbook,5,false) then raise exception 'Workbook could not be hidden'; end if;
  perform set_config('request.jwt.claim.sub',buyer,true);
  if exists(select 1 from public.runa_course_catalog(workbook))
    or exists(select 1 from public.runa_course_publications where slug=workbook) then
    raise exception 'Hidden workbook was still accessible';
  end if;
end;
$workbook_tests$;
reset role;
rollback;
select 'passed' as workbooks_rollback, booking_mode from public.booking_security_settings where id=1;
