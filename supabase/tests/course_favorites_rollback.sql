begin;

do $fixtures$
declare
  editor_id uuid := gen_random_uuid();
  first_id uuid := gen_random_uuid();
  second_id uuid := gen_random_uuid();
begin
  if has_table_privilege('anon','public.runa_course_favorites','select')
    or has_column_privilege('authenticated','public.runa_course_favorites','user_id','insert')
    or has_table_privilege('authenticated','public.runa_course_favorites','update') then
    raise exception 'Favorite privileges are too broad';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (editor_id,editor_id||'@example.invalid',now(),false),
    (first_id,first_id||'@example.invalid',now(),false),
    (second_id,second_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (editor_id,'admin'),(first_id,'member'),(second_id,'member');
  perform set_config('runa.favorites_editor',editor_id::text,true);
  perform set_config('runa.favorites_first',first_id::text,true);
  perform set_config('runa.favorites_second',second_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  editor_id uuid := current_setting('runa.favorites_editor')::uuid;
  first_id uuid := current_setting('runa.favorites_first')::uuid;
  second_id uuid := current_setting('runa.favorites_second')::uuid;
  course text := gen_random_uuid()::text;
  draft text := gen_random_uuid()::text;
begin
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  insert into public.runa_course_drafts(slug,title,body) values (course,'QA Favorit','Geschützter Lerninhalt'),(draft,'QA Entwurf','Privater Entwurf');
  insert into public.runa_course_access_settings(slug,price_rappen) values(course,1500);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Publishing favorite fixture failed'; end if;

  perform set_config('request.jwt.claim.sub',first_id::text,true);
  begin
    insert into public.runa_course_favorites(slug) values(draft);
    raise exception 'An unpublished item was added';
  exception when insufficient_privilege then
    null;
  end;
  insert into public.runa_course_favorites(slug) values(course) on conflict (user_id,slug) do nothing;
  insert into public.runa_course_favorites(slug) values(course) on conflict (user_id,slug) do nothing;
  if (select count(*) from public.runa_course_favorites f where f.slug=course and f.user_id=first_id) <> 1
    or exists(select 1 from public.runa_course_publications where slug=course) then
    raise exception 'The favorite was stored twice or granted access to the item';
  end if;

  perform set_config('request.jwt.claim.sub',second_id::text,true);
  if exists(select 1 from public.runa_course_favorites where slug=course) then raise exception 'Another customer saw the favorite'; end if;
  delete from public.runa_course_favorites where slug=course;
  if found then raise exception 'Another customer removed the favorite'; end if;

  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  if exists(select 1 from public.runa_course_favorites where slug=course) then raise exception 'The admin saw a customer favorite'; end if;
  if not public.runa_set_course_publication(course,2,false) then raise exception 'Withdrawing the fixture failed'; end if;

  perform set_config('request.jwt.claim.sub',first_id::text,true);
  if exists(select 1 from public.runa_course_catalog(course)) then raise exception 'The favorite bypassed withdrawal'; end if;
  delete from public.runa_course_favorites where slug=course;
  if not found then raise exception 'The member could not remove their saved item'; end if;
end;
$verify$;
select 'Course favorites are private, idempotent and respect publication and access' as result;
rollback;
