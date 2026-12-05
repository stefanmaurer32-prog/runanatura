-- Check the public projection and release gate with fictional course data.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('5044ec09-4d9e-49f7-99d8-786490b3f307','runa-public-preview-member@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('5044ec09-4d9e-49f7-99d8-786490b3f307','member');

set local role authenticated;
do $test$
declare
  course text := '4d384855-dfb7-49f0-af40-e61aa6362a93';
  syllabus jsonb := '[{"id":"884f3aac-d8ed-4aea-9d1d-425d10e3fd8b","title":"Kapitel","lessons":[
    {"id":"b39f669a-be88-41f4-a738-762e14b8d93c","title":"Interne Lektion","text":"Privater Lektionsinhalt","exercise":"","minutes":3}]}]';
  expected jsonb := '{"offerHighlights":"Arbeitsbuch","offerFlow":"Ankommen und vertiefen","previewTitle":"Lektionsprobe","previewText":"Öffentliche Probe"}';
  approved_at timestamptz;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.test_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body,curriculum,details)
  values (course,'Öffentliches Lernangebot','Beschreibung','Geschützter Kurstext',syllabus,
    expected || '{"introVideo":"https://example.invalid/private.mp4","linkedWorkbook":"aa32ea34-2398-476c-97ec-9b278226dd35"}');
  if public.runa_set_public_learning_offer(course,now(),true) then raise exception 'Unpublished course approved'; end if;
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Course publication failed'; end if;
  if exists (select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'Course became public without separate approval';
  end if;
  select published_at into approved_at from public.runa_course_publications where slug=course;
  if public.runa_set_public_learning_offer(course,approved_at-interval '1 second',true)
     or not public.runa_set_public_learning_offer(course,approved_at,true) then
    raise exception 'Invalid approval version handling';
  end if;
  if (select details from public.runa_public_learning_offers where slug=course) is distinct from expected then
    raise exception 'Public details were not restricted to the approved fields';
  end if;
  perform set_config('request.jwt.claim.sub','5044ec09-4d9e-49f7-99d8-786490b3f307',true);
  if public.runa_set_public_learning_offer(course,approved_at,true)
     or public.runa_set_public_learning_offer(course,null,false) then
    raise exception 'A member could change public approval';
  end if;
end;
$test$;
reset role;

set local role anon;
do $test$
begin
  if not exists(select 1 from public.runa_public_learning_offers
      where slug='4d384855-dfb7-49f0-af40-e61aa6362a93'
      and title='Öffentliches Lernangebot' and details->>'previewText'='Öffentliche Probe') then
    raise exception 'Approved offer unavailable to visitors';
  end if;
  if has_function_privilege('anon','public.runa_set_public_learning_offer(text,timestamptz,boolean)','execute')
     or has_table_privilege('anon','public.runa_course_publications','select') then
    raise exception 'Anonymous role has publishing or full course privileges';
  end if;
end;
$test$;
reset role;

set local role authenticated;
do $test$
declare
  course text := '4d384855-dfb7-49f0-af40-e61aa6362a93';
  approved_at timestamptz;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.test_admin'),true);
  select published_at into approved_at from public.runa_course_publications where slug=course;
  update public.runa_course_drafts set summary='Neue Beschreibung', revision=3 where slug=course;
  if (select summary from public.runa_public_learning_offers where slug=course) is distinct from 'Beschreibung' then
    raise exception 'Draft changes reached the public offer';
  end if;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Updated edition could not be published'; end if;
  if exists(select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'New published edition bypassed separate approval';
  end if;
  select published_at into approved_at from public.runa_course_publications where slug=course;
  if not public.runa_set_public_learning_offer(course,approved_at,true) then raise exception 'Reapproval failed'; end if;
  if not public.runa_set_public_learning_offer(course,null,false) then raise exception 'Withdrawal failed'; end if;
  if exists(select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'Public offer remained after withdrawal';
  end if;
  if not public.runa_set_public_learning_offer(course,approved_at,true) then raise exception 'Second reapproval failed'; end if;
  if not public.runa_set_course_publication(course,4,false) then raise exception 'Course could not be hidden'; end if;
  if exists(select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'Hidden course still had a public offer';
  end if;
end;
$test$;
reset role;
rollback;
