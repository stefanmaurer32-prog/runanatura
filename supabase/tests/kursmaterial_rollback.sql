begin;

do $$
declare
  member_id uuid;
  administrator_id uuid;
begin
  select user_id into member_id from public.user_roles where role = 'member' limit 1;
  select user_id into administrator_id from public.user_roles where role in ('admin', 'superadmin')
    order by case when role = 'admin' then 0 else 1 end limit 1;
  if member_id is null or administrator_id is null or member_id = administrator_id then
    raise exception 'The rollback test needs distinct member and administrator accounts';
  end if;
  perform set_config('runa_test.member', member_id::text, true);
  perform set_config('runa_test.admin', administrator_id::text, true);
end;
$$;

set local role anon;
do $$
begin
  begin
    perform slug from public.runa_course_publications limit 1;
    raise exception 'Anonymous access to course material';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
do $$
declare
  material text := gen_random_uuid()::text;
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  insert into public.runa_course_drafts (slug, title, summary, body)
  values (material, 'Rollback test', '', 'First edition');

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if exists (select slug from public.runa_course_drafts where slug = material)
     or public.runa_set_course_publication(material, 1, true)
     or public.runa_set_course_progress(material, 1, true) then
    raise exception 'A member saw or changed an unpublished draft';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if not public.runa_set_course_publication(material, 1, true)
     or public.runa_set_course_publication(material, 1, false) then
    raise exception 'Publishing did not enforce the current draft revision';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if not exists (select slug from public.runa_course_publications where slug = material and body = 'First edition')
     or not public.runa_set_course_progress(material, 1, true)
     or not public.runa_set_course_progress(material, 1, true) then
    raise exception 'The published version or repeatable completion failed';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if exists (select user_id from public.runa_course_progress where slug = material) then
    raise exception 'Another account could read the member''s progress';
  end if;
  update public.runa_course_drafts set body = 'Second edition', revision = revision + 1 where slug = material;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if not exists (select slug from public.runa_course_publications where slug = material and body = 'First edition') then
    raise exception 'An unpublished edit replaced the visible edition';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if not public.runa_set_course_publication(material, 3, true) then
    raise exception 'The revised draft could not be published';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if public.runa_set_course_progress(material, 1, true)
     or not exists (select slug from public.runa_course_publications where slug = material and body = 'Second edition' and version = 2)
     or exists (select slug from public.runa_course_progress where slug = material and version = 2) then
    raise exception 'Progress from the older edition carried over or could be written again';
  end if;
  if not public.runa_set_course_progress(material, 2, true) or not public.runa_set_course_progress(material, 2, false) then
    raise exception 'A member could not mark and clear their current progress';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if not public.runa_set_course_publication(material, 4, false) then raise exception 'Hiding failed'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if exists (select slug from public.runa_course_publications where slug = material)
     or public.runa_set_course_progress(material, 2, true) then
    raise exception 'A hidden course was readable or could be marked complete';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if not public.runa_set_course_publication(material, 5, true) then raise exception 'Restoring failed'; end if;
  if not exists (select slug from public.runa_course_publications where slug = material and visible and version = 2) then
    raise exception 'Restoring the same edition changed its version';
  end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select slug from public.runa_course_publications where slug = material) then
    raise exception 'An authenticated account without the member role accessed the course';
  end if;
end;
$$;

reset role;
select 'Course permissions, editions and progress verified' as result;
rollback;
