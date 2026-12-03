begin;

do $$
declare
  member_id uuid;
  administrator_id uuid;
begin
  select user_id into member_id from public.user_roles where role = 'member' limit 1;
  select user_id into administrator_id from public.user_roles where role in ('admin', 'superadmin')
    order by case when role = 'admin' then 0 else 1 end limit 1;
  if member_id is null or administrator_id is null then
    raise exception 'The rollback test needs an existing member and an existing administrator role';
  end if;

  perform set_config('runa_test.member', member_id::text, true);
  perform set_config('runa_test.admin', administrator_id::text, true);
  perform set_config('runa_test.group', 'rollback-' || left(gen_random_uuid()::text, 8), true);
end;
$$;

set local role anon;
do $$
begin
  begin
    perform slug from public.runa_community_groups limit 1;
    raise exception 'An anonymous visitor accessed the community';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
do $$
declare
  group_id text := current_setting('runa_test.group');
  post_id_test uuid := gen_random_uuid();
  reply_id_test uuid := gen_random_uuid();
  chosen_name text := 'Rollback test';
  affected integer;
begin
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select slug from public.runa_community_groups) then raise exception 'An account without a member role saw groups'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  insert into public.runa_community_groups (slug, title) values (group_id, 'Rollback test');

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  begin
    insert into public.runa_community_posts (id, group_slug, title, body)
    values (post_id_test, group_id, 'Rollback test', 'Before joining');
    raise exception 'An account posted without joining';
  exception when insufficient_privilege then
    null;
  end;

  if exists (select display_name from public.runa_community_profiles) then
    update public.runa_community_profiles set display_name = chosen_name where user_id = auth.uid();
  else
    insert into public.runa_community_profiles (display_name) values (chosen_name);
  end if;

  insert into public.runa_community_memberships (group_slug) values (group_id);
  insert into public.runa_community_posts (id, group_slug, title, body)
  values (post_id_test, group_id, 'Rollback test', 'After joining');
  insert into public.runa_community_replies (id, post_id, body)
  values (reply_id_test, post_id_test, 'Reply');
  if not exists (select id from public.runa_community_posts where id = post_id_test and author = chosen_name) then
    raise exception 'The author was not derived from the community profile';
  end if;

  update public.runa_community_posts set hidden = true where id = post_id_test;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'A member moderated a post'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  if exists (select user_id from public.runa_community_memberships where group_slug = group_id) then
    raise exception 'The administrator session exposed another member''s subscription';
  end if;
  update public.runa_community_posts set hidden = true where id = post_id_test;
  if not exists (select id from public.runa_community_replies where id = reply_id_test) then
    raise exception 'Moderation could not read the hidden thread';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if exists (select id from public.runa_community_posts where id = post_id_test)
     or exists (select id from public.runa_community_replies where id = reply_id_test) then
    raise exception 'The hidden post or its reply was readable by a non-admin';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  update public.runa_community_posts set hidden = false where id = post_id_test;
  update public.runa_community_groups set archived = true where slug = group_id;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if not exists (select id from public.runa_community_posts where id = post_id_test) then
    raise exception 'An archived group was not readable';
  end if;
  begin
    insert into public.runa_community_replies (id, post_id, body) values (gen_random_uuid(), post_id_test, 'Archived');
    raise exception 'A member replied to an archived group';
  exception when insufficient_privilege then
    null;
  end;

  delete from public.runa_community_memberships where group_slug = group_id and user_id = auth.uid();
  if exists (select group_slug from public.runa_community_memberships where group_slug = group_id) then
    raise exception 'Leaving the group did not remove the membership';
  end if;
end;
$$;

reset role;
select 'Community permissions verified' as result;
rollback;
