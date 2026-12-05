-- Verify that link approval and directory listing are separate, then roll back the fixture.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('ae899ed1-07e2-452e-ad20-aa1cb0dcec29','runa-public-catalog-member@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values ('ae899ed1-07e2-452e-ad20-aa1cb0dcec29','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  course text := '9994eef3-427c-4c3b-8ef9-d69e53a2ade9';
  approved_at timestamptz;
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_course_drafts(slug,title,summary,body)
  values (course,'Testangebot für die Übersicht','Kurzbeschreibung','Privater Inhalt');
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Test publication failed'; end if;
  select p.published_at into approved_at from public.runa_course_publications p where p.slug=course;

  if public.runa_set_public_learning_listing(course,approved_at,true) then
    raise exception 'A directory listing implicitly approved the public link';
  end if;
  if not public.runa_set_public_learning_offer(course,approved_at,true) then raise exception 'Link approval failed'; end if;
  if exists(select 1 from public.runa_public_learning_offers where slug=course)
     or not exists(select 1 from public.runa_get_public_learning_offer(course) where not listed) then
    raise exception 'Link-only offer was present in the directory or missing on its own URL';
  end if;
  if public.runa_set_public_learning_listing(course,approved_at-interval '1 second',true) then
    raise exception 'Stale listing action was accepted';
  end if;

  perform set_config('request.jwt.claim.sub','ae899ed1-07e2-452e-ad20-aa1cb0dcec29',true);
  if public.runa_set_public_learning_listing(course,approved_at,true) then
    raise exception 'Member could list an offer';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_public_learning_listing(course,approved_at,true) then
    raise exception 'Explicit directory approval failed';
  end if;
end;
$test$;
reset role;

set local role anon;
do $test$
begin
  if not exists(select 1 from public.runa_public_learning_offers
      where slug='9994eef3-427c-4c3b-8ef9-d69e53a2ade9' and listed) then
    raise exception 'Listed offer unavailable to visitors';
  end if;
  if has_function_privilege('anon','public.runa_set_public_learning_listing(text,timestamptz,boolean)','execute') then
    raise exception 'Visitors have listing permissions';
  end if;
end;
$test$;
reset role;

set local role authenticated;
do $test$
declare
  course text := '9994eef3-427c-4c3b-8ef9-d69e53a2ade9';
  approved_at timestamptz;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.test_admin'),true);
  select p.published_at into approved_at from public.runa_course_publications p where p.slug=course;

  if not public.runa_set_public_learning_listing(course,approved_at,false) then
    raise exception 'Could not remove the directory listing';
  end if;
  if exists(select 1 from public.runa_public_learning_offers where slug=course)
     or not exists(select 1 from public.runa_get_public_learning_offer(course) where not listed) then
    raise exception 'Removing the listing also removed the public link';
  end if;
  if not public.runa_set_public_learning_listing(course,approved_at,true) then raise exception 'Relisting failed'; end if;
  if not public.runa_set_public_learning_offer(course,null,false) then raise exception 'Link withdrawal failed'; end if;
  if exists(select 1 from public.runa_get_public_learning_offer(course))
     or exists(select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'A withdrawn offer remained public';
  end if;
  if not public.runa_set_public_learning_offer(course,approved_at,true) then raise exception 'Link reapproval failed'; end if;
  if not exists(select 1 from public.runa_get_public_learning_offer(course) where not listed) then
    raise exception 'Previous listing was restored without approval';
  end if;
  if not public.runa_set_public_learning_listing(course,approved_at,true) then raise exception 'Relisting failed'; end if;
  update public.runa_course_drafts set summary='Neue Fassung im Test',revision=3 where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'New publication failed'; end if;
  if exists(select 1 from public.runa_get_public_learning_offer(course))
     or exists(select 1 from public.runa_public_learning_offers where slug=course) then
    raise exception 'New edition retained its old public link or listing';
  end if;
end;
$test$;
reset role;
rollback;
