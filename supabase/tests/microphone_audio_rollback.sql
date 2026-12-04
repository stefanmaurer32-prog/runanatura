-- Testaufnahme und Sichtbarkeitsprüfung. Die Datenänderungen werden zurückgerollt.
begin;
select set_config('runa.test_audio_admin', (
  select user_id::text from public.user_roles where role in ('admin', 'superadmin') limit 1
), true) is not null;
select set_config('runa.test_audio_member', (
  select user_id::text from public.user_roles where role = 'member' limit 1
), true) is not null;

set local role authenticated;
do $test$
declare
  v_id text := '9b248e99-ea91-49ff-8d75-ffd3725c84c2';
  v_key text := 'audiothek/' || v_id || '/' || repeat('d', 64) || '.webm';
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa.test_audio_admin'), true);
  if public.is_admin() is distinct from true then raise exception 'Kein Admin für den Test verfügbar'; end if;

  insert into public.runa_audio_entries (id, kind, title, audio_key, duration_seconds)
  values (v_id, 'webm', 'Testaufnahme mit Rollback', v_key, 12);
  if not exists (select 1 from public.runa_audio_entries where id = v_id and not visible and duration_seconds = 12) then
    raise exception 'Der WebM-Entwurf konnte nicht gespeichert werden';
  end if;

  if public.runa_confirm_audio_upload(v_id, v_key) then
    raise exception 'Ein Upload ohne gespeicherte Datei wurde bestätigt';
  end if;
  if public.runa_replace_audio_asset(v_id, 1, v_key, 'webm', 12) then
    raise exception 'Eine nicht vorhandene Datei konnte ausgewählt werden';
  end if;

  begin
    update public.runa_audio_entries set audio_key = replace(v_key, '.webm', '.wav') where id = v_id;
    raise exception 'Dateiformat und Speicherpfad stimmen nicht überein';
  exception when check_violation then
    null;
  end;

  perform set_config('request.jwt.claim.sub', current_setting('runa.test_audio_member'), true);
  if public.runa_community_access() is distinct from true then
    raise exception 'Kein Mitglied für den Test verfügbar';
  end if;
  if exists (select 1 from public.runa_audio_entries where id = v_id) then
    raise exception 'Ein Mitglied sieht einen unfreigegebenen WebM-Entwurf';
  end if;
end;
$test$;
reset role;
rollback;

select 'passed' as microphone_audio_rollback, booking_mode from public.booking_security_settings where id = 1;
