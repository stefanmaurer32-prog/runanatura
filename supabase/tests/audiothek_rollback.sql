begin;

do $$
declare
  administrator_id uuid;
  member_id uuid;
begin
  select user_id into administrator_id from public.user_roles where role in ('admin', 'superadmin')
    order by case when role = 'admin' then 0 else 1 end limit 1;
  select user_id into member_id from public.user_roles where role = 'member' limit 1;
  if administrator_id is null or member_id is null or administrator_id = member_id then
    raise exception 'The rollback test needs distinct member and administrator accounts';
  end if;
  if not exists (select id from storage.buckets where id = 'meditations' and not public) then
    raise exception 'Meditations must use a private bucket';
  end if;
  perform set_config('runa_test.admin', administrator_id::text, true);
  perform set_config('runa_test.member', member_id::text, true);
end;
$$;

set local role anon;
do $$
begin
  begin
    perform id from public.runa_audio_entries limit 1;
    raise exception 'Anonymous access to audio entries';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
do $$
declare
  mp3_id text := gen_random_uuid()::text;
  widget_id text := gen_random_uuid()::text;
  file_key text := 'audiothek/' || mp3_id || '/' || repeat('a', 64) || '.mp3';
  affected integer;
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  insert into public.runa_audio_entries (id, kind, title, audio_key) values (mp3_id, 'mp3', 'Rollback MP3', file_key);
  insert into public.runa_audio_entries (id, kind, title, widget_url) values
    (widget_id, 'insight', 'Rollback track', 'https://widgets.insighttimer.com/track/rollback-track');

  if public.runa_confirm_audio_upload(mp3_id, file_key) then raise exception 'An absent file was confirmed'; end if;
  begin
    update public.runa_audio_entries set uploaded_at = now(), visible = true where id = mp3_id;
    raise exception 'An entry without a file could be published';
  exception when insufficient_privilege or check_violation then
    null;
  end;
  begin
    update public.runa_audio_entries set visible = true where id = widget_id;
    raise exception 'A single track was published without a direct link';
  exception when check_violation then
    null;
  end;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if exists (select id from public.runa_audio_entries where id in (mp3_id, widget_id))
     or public.runa_confirm_audio_upload(mp3_id, file_key) then raise exception 'A member accessed a draft'; end if;
  update public.runa_audio_entries set title = 'Unapproved change' where id = 'waldspaziergang-schweizerdeutsch';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'A member edited an entry'; end if;
  if exists (select name from storage.objects where bucket_id = 'meditations') then
    raise exception 'A member had direct access to the media bucket';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  update public.runa_audio_entries set visible = true,
    source_url = 'https://insighttimer.com/rollback/guided-meditations/rollback-track' where id = widget_id;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if not exists (select id from public.runa_audio_entries where id = widget_id) then
    raise exception 'A published entry was unavailable to a member';
  end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select id from public.runa_audio_entries where id = widget_id) then
    raise exception 'An account without the member role accessed the audio';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.admin'), true);
  update public.runa_audio_entries set visible = false where id = widget_id;

  perform set_config('request.jwt.claim.sub', current_setting('runa_test.member'), true);
  if exists (select id from public.runa_audio_entries where id = widget_id) then raise exception 'Hidden entry remained readable'; end if;
end;
$$;

reset role;
select 'Audio visibility, permissions and upload state verified' as result;
rollback;
