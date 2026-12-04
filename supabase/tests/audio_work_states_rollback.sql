-- Project-owner transaction. Every fixture and change is rolled back.
begin;
select set_config('runa.work_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
select set_config('runa.work_member',(select user_id::text from public.user_roles where role='member' limit 1),true) is not null;

insert into public.runa_audio_entries(id,kind,title,audio_key,uploaded_at,duration_seconds)
values('b719f8eb-057d-4e0c-8907-a65bf5fcbf61','wav','Test Arbeitsstand',
  'audiothek/b719f8eb-057d-4e0c-8907-a65bf5fcbf61/'||repeat('a',64)||'.wav',now(),12);
insert into storage.objects(bucket_id,name)
values('meditations','klangbibliothek/bd13db0b-dc9b-4f59-ae1a-6e5703c72e3c/'||repeat('c',64)||'.wav');
insert into public.runa_sound_tracks
  (id,title,category,origin,license,proof,commercial,derivatives,reviewed,stored,format,object_key,duration_seconds,size_bytes)
values('bd13db0b-dc9b-4f59-ae1a-6e5703c72e3c','Testklang','Waldgeräusche','own','Testlizenz','Testnachweis',
  true,true,true,true,'wav','klangbibliothek/bd13db0b-dc9b-4f59-ae1a-6e5703c72e3c/'||repeat('c',64)||'.wav',4,1024);

set local role authenticated;
do $tests$
declare
  source_id text := 'b719f8eb-057d-4e0c-8907-a65bf5fcbf61';
  original_version text := repeat('a',64)||'.wav';
  new_version text := repeat('b',64)||'.wav';
  work_id uuid := 'd395bd74-cf9d-4484-bf24-99fb1b429b51';
  music_id uuid := 'bd13db0b-dc9b-4f59-ae1a-6e5703c72e3c';
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.work_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing admin fixture'; end if;
  insert into public.runa_audio_work_states
    (id,entry_id,source_version,name,clip_start,clip_end,fade_in,fade_out,preset,source_level_db,music_level,ducking_db,music_track_id)
  values(work_id,source_id,original_version,'Erste Mischung',1.2,10.4,0.9,0.6,'voice',-4,21,10,music_id);
  if not exists(select 1 from public.runa_audio_work_states w
    where w.id=work_id and w.clip_start=1.2 and w.clip_end=10.4 and w.music_track_id=music_id and w.ducking_db=10) then
    raise exception 'The state did not round-trip';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.work_member'),true);
  if public.runa_community_access() is distinct from true or exists(select 1 from public.runa_audio_work_states where id=work_id) then
    raise exception 'Member fixture missing or could read private work';
  end if;
  delete from public.runa_audio_work_states where id=work_id;
  if found then raise exception 'A member deleted private work'; end if;
  begin
    insert into public.runa_audio_work_states
      (id,entry_id,source_version,name,clip_start,fade_in,fade_out,preset,source_level_db,music_level,ducking_db)
    values(gen_random_uuid(),source_id,original_version,'Member attempt',0,0,0,'voice',0,0,0);
    raise exception 'A member created private work';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.work_admin'),true);
  update public.runa_sound_tracks set reviewed=false where id=music_id;
  begin
    insert into public.runa_audio_work_states
      (id,entry_id,source_version,name,clip_start,fade_in,fade_out,preset,source_level_db,music_level,ducking_db,music_track_id)
    values(gen_random_uuid(),source_id,original_version,'Revoked music',0,0,0,'voice',0,0,0,music_id);
    raise exception 'Unreviewed track attached to a new state';
  exception when insufficient_privilege then null;
  end;

  update public.runa_audio_entries set audio_key='audiothek/'||source_id||'/'||new_version where id=source_id;
  begin
    insert into public.runa_audio_work_states
      (id,entry_id,source_version,name,clip_start,fade_in,fade_out,preset,source_level_db,music_level,ducking_db)
    values(gen_random_uuid(),source_id,original_version,'Previous file',0,0,0,'voice',0,0,0);
    raise exception 'A stale original version was accepted';
  exception when insufficient_privilege then null;
  end;
  insert into public.runa_audio_work_states
    (id,entry_id,source_version,name,clip_start,fade_in,fade_out,preset,source_level_db,music_level,ducking_db)
  values(gen_random_uuid(),source_id,new_version,'Neue Fassung',0,0,0,'ambient',2,0,0);
  if (select count(*) from public.runa_audio_work_states where entry_id=source_id)<>2 then
    raise exception 'Changing the file removed previous work';
  end if;

  update public.runa_audio_entries set lifecycle='trash' where id=source_id;
  if not exists(select 1 from public.runa_audio_trash_preview(0) p where p.entry_id=source_id and 'studio'=any(p.blockers))
    or (select p.status from public.runa_queue_audio_purge(
      jsonb_build_array(jsonb_build_object('id',source_id,'revision',1)), 'LÖSCHEN') p) is distinct from 'blocked' then
    raise exception 'Audio work did not protect the original in the trash';
  end if;
  delete from public.runa_audio_work_states where entry_id=source_id;
  if exists(select 1 from public.runa_audio_work_states where entry_id=source_id)
    or (select p.status from public.runa_queue_audio_purge(
     jsonb_build_array(jsonb_build_object('id',source_id,'revision',1)), 'LÖSCHEN') p) is distinct from 'done' then
    raise exception 'An administrator could not remove the private state and release the audio for deletion';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as audio_work_states_rollback,booking_mode from public.booking_security_settings where id=1;
