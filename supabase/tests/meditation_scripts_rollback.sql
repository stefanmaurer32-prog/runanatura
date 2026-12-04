-- Run as the project owner. Script fixtures are rolled back.
begin;
select set_config('runa.script_test_admin', (
  select user_id::text from public.user_roles where role in ('admin', 'superadmin') limit 1
), true) is not null;
select set_config('runa.script_test_member', (
  select user_id::text from public.user_roles where role='member' limit 1
), true) is not null;

do $privileges$
begin
  if has_table_privilege('anon', 'public.runa_meditation_scripts', 'select')
    or has_table_privilege('authenticated', 'public.runa_meditation_scripts', 'delete') then
    raise exception 'Meditation scripts have unexpected privileges';
  end if;
end;
$privileges$;

set local role authenticated;
do $test$
declare
  v_id uuid := '7a8fe552-865a-4184-8c45-56685b1991d4';
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa.script_test_admin'), true);
  if public.is_admin() is distinct from true then raise exception 'Admin fixture unavailable'; end if;

  insert into public.runa_meditation_scripts (id, title, theme, planned_minutes, body)
  values (v_id, 'Meditationstext mit Rollback', 'natur', 5, E'Ein Moment Stille.\n\n[Pause 30 s]');

  update public.runa_meditation_scripts set body = 'Zweite Fassung.', revision = 2, updated_at = now()
  where id = v_id and revision = 1;
  if not found then raise exception 'Admin could not save the draft'; end if;

  update public.runa_meditation_scripts set body = 'Veraltete Fassung.', revision = 2
  where id = v_id and revision = 1;
  if found then raise exception 'A stale revision overwrote the saved draft'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.script_test_member'), true);
  if public.runa_community_access() is distinct from true then raise exception 'Member fixture unavailable'; end if;
  if exists (select 1 from public.runa_meditation_scripts where id = v_id) then
    raise exception 'A member can read an admin draft';
  end if;
  update public.runa_meditation_scripts set body = 'Fremde Eingabe.' where id = v_id;
  if found then raise exception 'A member updated an admin draft'; end if;

  begin
    insert into public.runa_meditation_scripts (title, theme, planned_minutes, body)
    values ('Fremder Text', 'natur', 5, 'Berechtigungstest');
    raise exception 'A member created an admin draft';
  exception when insufficient_privilege then
    null;
  end;
end;
$test$;
reset role;
rollback;
select 'passed' as meditation_scripts_rollback, booking_mode from public.booking_security_settings where id=1;
