-- Run as project owner. Fixtures, metadata and audit rows are rolled back.
begin;
select set_config('runa.purge_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
select set_config('runa.purge_member',(select user_id::text from public.user_roles where role='member' limit 1),true) is not null;

do $setup$
declare
  blocked_id text := '7f788ab5-92b0-408c-aec3-0ef6c0b68b2c';
  clean_id text := 'c730c29b-50c0-4a58-b294-4d5848a8744f';
  widget_id text := '150d39fc-9d6b-44d6-8c88-7ff9da25aea0';
  fixture_member uuid := current_setting('runa.purge_member')::uuid;
  list_id uuid;
  package_id uuid;
begin
  insert into public.runa_audio_entries(id,kind,title,audio_key)
  values(blocked_id,'mp3','Test Verknüpfung','audiothek/'||blocked_id||'/'||repeat('a',64)||'.mp3'),
    (clean_id,'mp3','Test Eigenaufnahme','audiothek/'||clean_id||'/'||repeat('b',64)||'.mp3');
  insert into public.runa_audio_entries(id,kind,title,widget_url)
  values(widget_id,'insight','Test Widget','https://widgets.insighttimer.com/playlist/test-purge');
  insert into storage.objects(bucket_id,name,metadata) values
    ('meditations','audiothek/'||clean_id||'/'||repeat('b',64)||'.mp3','{"size":2048}'),
    ('meditations','audiothek/'||clean_id||'/cover-'||repeat('f',64)||'.jpg','{"size":512}'),
    ('meditations','klangbibliothek/'||clean_id||'/'||repeat('c',64)||'.wav','{"size":4096}');
  insert into public.runa_audio_playlists(user_id,name) values(fixture_member,'Testliste Papierkorb') returning id into list_id;
  insert into public.runa_audio_playlist_items(playlist_id,entry_id) values(list_id,blocked_id);
  insert into public.runa_audio_entitlements(entry_id,user_id,email) values(blocked_id,fixture_member,'trash-fixture@example.invalid');
  insert into public.runa_membership_packages(name,billing_period) values('Papierkorb Testpaket','einmalig') returning id into package_id;
  insert into public.runa_membership_audio(package_id,entry_id) values(package_id,blocked_id);
  insert into public.runa_digital_orders(id,user_id,customer_email,item_kind,item_id,item_title,price_rappen)
  values(gen_random_uuid(),fixture_member,'trash-fixture@example.invalid','audio',blocked_id,'Test Verknüpfung',800);
  insert into public.runa_digital_orders(id,user_id,customer_email,item_kind,item_id,item_title,price_rappen,state,resolved_at)
  values(gen_random_uuid(),fixture_member,'trash-fixture@example.invalid','audio',clean_id,'Test Eigenaufnahme',800,'cancelled',now());
  insert into public.runa_course_drafts(slug,title,body)
  values(gen_random_uuid()::text,'Papierkorb Testkurs','/mitglieder/audiothek/'||blocked_id||'/audio');
  insert into public.runa_compass_drafts(slug,definition)
  values('papierkorb-testkompass',jsonb_build_object('recommendations',jsonb_build_array(jsonb_build_object('reference',blocked_id,'kind','audio'))));
  insert into public.runa_meditation_scripts(title,theme,planned_minutes,body)
  values('Test Skript','natur',3,'https://example.invalid/admin/audio#audio-'||blocked_id);
  update public.runa_audio_entries set lifecycle='trash' where id in (blocked_id,clean_id,widget_id);
end;
$setup$;

set local role authenticated;
do $tests$
declare
  blocked_id text := '7f788ab5-92b0-408c-aec3-0ef6c0b68b2c';
  clean_id text := 'c730c29b-50c0-4a58-b294-4d5848a8744f';
  widget_id text := '150d39fc-9d6b-44d6-8c88-7ff9da25aea0';
  selected jsonb := jsonb_build_array(jsonb_build_object('id',blocked_id,'revision',1),
    jsonb_build_object('id',clean_id,'revision',1),jsonb_build_object('id',widget_id,'revision',1));
  actual jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.purge_member'),true);
  if public.is_admin() is true or public.runa_community_access() is distinct from true
    or exists(select 1 from public.runa_audio_trash_preview(0))
    or exists(select 1 from public.runa_queue_audio_purge(selected,'LÖSCHEN'))
    or public.runa_finish_audio_purge(array[clean_id])<>0 then
    raise exception 'A member gained trash administration access or the fixture is incorrect';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.purge_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing admin fixture'; end if;
  if not exists(select 1 from public.runa_audio_trash_preview(0) p where p.entry_id=blocked_id
    and p.blockers @> array['playlists','access','packages','orders','courses','compass','scripts'])
    or not exists(select 1 from public.runa_audio_trash_preview(0) p where p.entry_id=clean_id
      and p.file_count=2 and p.bytes=2560 and cardinality(p.blockers)=0) then
    raise exception 'Dependency or media preview is incorrect';
  end if;
  if exists(select 1 from public.runa_queue_audio_purge(selected,'JA'))
    or exists(select 1 from public.runa_audio_purge_log l where l.entry_id in (blocked_id,clean_id,widget_id)) then
    raise exception 'Typing the confirmation is mandatory';
  end if;
  if (select status from public.runa_queue_audio_purge(jsonb_build_array(jsonb_build_object('id',clean_id,'revision',2)),'LÖSCHEN')) <> 'changed' then
    raise exception 'Stale preview did not invalidate the request';
  end if;

  select jsonb_object_agg(p.entry_id,p.status) into actual from public.runa_queue_audio_purge(selected,'LÖSCHEN') p;
  if actual is distinct from jsonb_build_object(blocked_id,'blocked',clean_id,'queued',widget_id,'done')
    or exists(select 1 from public.runa_audio_entries a where a.id in (clean_id,widget_id))
    or not exists(select 1 from public.runa_audio_entries a where a.id=blocked_id) then
    raise exception 'Incorrect deletion for selection: %',actual;
  end if;
  if (select count(*) from public.runa_audio_purge_pending_files(array[clean_id,widget_id]))<>2
    or public.runa_finish_audio_purge(array[clean_id,widget_id])<>1
    or not exists(select 1 from public.runa_audio_purge_log l where l.entry_id=widget_id and l.cleaned_at is not null) then
    raise exception 'Durable retry state is inconsistent';
  end if;
  if (select status from public.runa_queue_audio_purge(jsonb_build_array(jsonb_build_object('id',clean_id,'revision',1)),'LÖSCHEN')) <> 'queued' then
    raise exception 'Interrupted cleanup could not be retried';
  end if;
  begin
    insert into storage.objects(bucket_id,name)
    values('meditations','audiothek/'||clean_id||'/'||repeat('d',64)||'.wav');
    raise exception 'A purged prefix accepted a new object';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.runa_audio_entries(id,kind,title,widget_url)
    values(widget_id,'insight','Reused identifier','https://widgets.insighttimer.com/playlist/test-purge-reused');
    raise exception 'A retired identifier was reused';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.purge_member'),true);
  if exists(select 1 from public.runa_audio_purge_log l where l.entry_id=clean_id)
    or exists(select 1 from public.runa_audio_purge_pending_files(array[clean_id])) then
    raise exception 'The private audit or cleanup path is visible to members';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as audio_trash_rollback,booking_mode from public.booking_security_settings where id=1;
