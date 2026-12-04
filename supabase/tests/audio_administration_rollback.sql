-- Run as the database owner. Changes are rolled back.
begin;

select set_config('runa.audio_test_admin', (
  select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1
), true) is not null;
select set_config('runa.audio_test_member', (
  select user_id::text from public.user_roles where role='member' limit 1
), true) is not null;

insert into public.runa_audio_entries(id,kind,title,widget_url,visible,release_at)
values ('29f243d2-af60-4c03-bbf8-cd81c638934d','insight','Rollback: Audioverwaltung',
  'https://widgets.insighttimer.com/playlist/runa-qa',true,now()+interval '1 day');

set local role authenticated;
do $tests$
declare
  original text := '29f243d2-af60-4c03-bbf8-cd81c638934d';
  copy_id text := 'b86dc14b-b809-402d-880b-afcb95ec58a9';
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa.audio_test_member'), true);
  if public.runa_community_access() is distinct from true then raise exception 'Member role unavailable'; end if;
  if public.runa_duplicate_audio_entry(original,1,copy_id)
    or exists (select 1 from public.runa_audio_entries where id=original) then
    raise exception 'Member could read or copy a scheduled entry';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.audio_test_admin'), true);
  if public.is_admin() is distinct from true then raise exception 'Admin role unavailable'; end if;
  if not public.runa_duplicate_audio_entry(original,1,copy_id)
    or not public.runa_duplicate_audio_entry(original,1,copy_id) then
    raise exception 'Admin could not create or retry the private copy';
  end if;
  if not exists (select 1 from public.runa_audio_entries where id=copy_id and not visible and release_at is null
    and title = 'Rollback: Audioverwaltung (Kopie)' and lifecycle='active') then
    raise exception 'The duplication did not create an unpublished draft';
  end if;

  begin
    update public.runa_audio_entries set lifecycle='archived' where id=original;
    raise exception 'A scheduled entry can be archived without cancelling its publication';
  exception when check_violation then null;
  end;
  update public.runa_audio_entries set lifecycle='archived', visible=false, release_at=null, revision=2
  where id=original and revision=1;
  if not found then raise exception 'Archiving failed'; end if;
  update public.runa_audio_entries set lifecycle='trash', revision=3 where id=original and revision=2;
  if not found then raise exception 'Moving to trash failed'; end if;
  if public.runa_duplicate_audio_entry(original,3,'55e258d2-119a-4abd-8484-46a21cc3ed7c') then
    raise exception 'The trash entry could be duplicated';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.audio_test_member'), true);
  if exists (select 1 from public.runa_audio_entries where id in (original, copy_id)) then
    raise exception 'Trash or draft visible to a member';
  end if;
  update public.runa_audio_entries set lifecycle='active' where id=original;
  if found then raise exception 'A member restored a trashed entry'; end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.audio_test_admin'), true);
  update public.runa_audio_entries set lifecycle='active', revision=4 where id=original and revision=3;
  if not found then raise exception 'Restore failed'; end if;
  if not exists (select 1 from public.runa_audio_entries where id=original and not visible and release_at is null) then
    raise exception 'Restoring republished the entry';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as audio_administration_rollback, booking_mode from public.booking_security_settings where id=1;
