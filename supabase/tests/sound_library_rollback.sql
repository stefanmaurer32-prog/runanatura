-- Run as project owner. The test metadata and all other writes are rolled back.
begin;
select set_config('runa.sound_test_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
select set_config('runa.sound_test_member',(select user_id::text from public.user_roles where role='member' limit 1),true) is not null;

insert into storage.objects(bucket_id,name) values
 ('meditations','klangbibliothek/9c24782b-8e78-40d9-a52e-fb9e8b4ead39/'||repeat('a',64)||'.wav'),
 ('meditations','audiothek/7242554f-3afc-4867-bc98-c8897e690da5/'||repeat('b',64)||'.mp3');

set local role authenticated;
do $tests$
declare
  sound uuid := '9c24782b-8e78-40d9-a52e-fb9e8b4ead39';
  entry text := '7242554f-3afc-4867-bc98-c8897e690da5';
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.sound_test_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing admin fixture'; end if;
  insert into public.runa_sound_tracks (id,title,category,origin,format,object_key,duration_seconds,size_bytes)
  values(sound,'Testklang','Waldgeräusche','import','wav','klangbibliothek/'||sound||'/'||repeat('a',64)||'.wav',2,512);
  update public.runa_sound_tracks set stored=true where id=sound;
  if not found then raise exception 'Stored file not confirmed'; end if;
  begin
    update public.runa_sound_tracks set reviewed=true where id=sound;
    raise exception 'Missing rights were treated as reviewed';
  exception when check_violation then null;
  end;

  insert into public.runa_audio_entries(id,kind,title,audio_key,sound_track_id)
  values(entry,'mp3','Mischtest','audiothek/'||entry||'/'||repeat('b',64)||'.mp3',sound);
  if not public.runa_confirm_audio_upload(entry,'audiothek/'||entry||'/'||repeat('b',64)||'.mp3') then
    raise exception 'Recording upload confirmation failed';
  end if;
  begin
    update public.runa_audio_entries set visible=true where id=entry;
    raise exception 'A mix was released without reviewed rights';
  exception when insufficient_privilege then null;
  end;

  update public.runa_sound_tracks set reviewed=true,commercial=true,derivatives=true,license='Testlizenz',
    proof='Privater Rollback-Nachweis',source_url='https://example.invalid/source',attribution_required=true,credit='Testcredit'
  where id=sound;
  update public.runa_audio_entries set visible=true where id=entry;
  begin
    update public.runa_audio_entries set price_rappen=900 where id=entry;
    raise exception 'Paid distribution was allowed without paid rights';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.sound_test_member'),true);
  if public.runa_community_access() is distinct from true then raise exception 'Missing member fixture'; end if;
  if exists(select 1 from public.runa_sound_tracks where id=sound)
    or not exists(select 1 from public.runa_playable_audio(entry))
    or not exists(select 1 from public.runa_audio_sound_credits() where entry_id=entry and credit='Testcredit') then
    raise exception 'Credits, private track permissions or playback are inconsistent';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.sound_test_admin'),true);
  update public.runa_sound_tracks set paid=true where id=sound;
  update public.runa_audio_entries set price_rappen=900 where id=entry;
  if not exists(select 1 from public.runa_digital_offer('audio',entry)) then
    raise exception 'The paid offer did not accept cleared rights';
  end if;
  update public.runa_sound_tracks set reviewed=false where id=sound;
  if exists(select 1 from public.runa_digital_offer('audio',entry)) then
    raise exception 'A withdrawn license still showed an offer';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.sound_test_member'),true);
  if exists(select 1 from public.runa_audio_entries where id=entry)
    or exists(select 1 from public.runa_audio_sound_credits() where entry_id=entry) then
    raise exception 'A revoked audio license was public';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as sound_library_rollback,booking_mode from public.booking_security_settings where id=1;
