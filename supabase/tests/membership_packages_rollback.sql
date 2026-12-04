-- Run as project owner. All changes roll back.
begin;
select set_config('runa.pack_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users (id,email,email_confirmed_at,is_anonymous) values
  ('31c7d2d5-4d94-4bc6-8d42-53b63ef739b1','runa-pack-a@example.invalid',now(),false),
  ('e9e89890-e534-42ec-97d8-05e17a46e4a2','runa-pack-b@example.invalid',now(),false);
insert into public.user_roles (user_id,role) values
  ('31c7d2d5-4d94-4bc6-8d42-53b63ef739b1','member'),
  ('e9e89890-e534-42ec-97d8-05e17a46e4a2','member');

insert into public.runa_audio_entries (id,kind,title,audio_key,uploaded_at,visible,price_rappen,package_only,release_at)
select id, 'mp3', title, 'audiothek/' || id || '/' || repeat('b',64) || '.mp3', now(), true, price, in_package, release_at
from (values
  ('727814de-cef2-4c1c-9c71-6a3a3404b18b','Freier Test',0,false,null::timestamptz),
  ('171f46f9-a624-40da-9638-25ebce61ad3b','Test mit Einzelpreis',1200,false,null),
  ('23724dbd-a43d-4179-b19e-56fda41d62a1','Test nur im Paket',0,true,null),
  ('41fc4dfe-cd25-40be-9ae8-30419f7853cf','Geplanter Pakettest',0,true,now()+interval '1 day')
) source(id,title,price,in_package,release_at);

set local role authenticated;
do $tests$
declare
  pack uuid := 'ce31781c-3f3a-47a0-a168-fadd0c2b105e';
  draft uuid := 'aa48dd43-1191-4cf9-9b76-1bdbabf53726';
  free_audio text := '727814de-cef2-4c1c-9c71-6a3a3404b18b';
  paid_audio text := '171f46f9-a624-40da-9638-25ebce61ad3b';
  pack_audio text := '23724dbd-a43d-4179-b19e-56fda41d62a1';
  scheduled_audio text := '41fc4dfe-cd25-40be-9ae8-30419f7853cf';
  member_a uuid := '31c7d2d5-4d94-4bc6-8d42-53b63ef739b1';
  member_b uuid := 'e9e89890-e534-42ec-97d8-05e17a46e4a2';
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.pack_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_membership_packages(id,name,billing_period) values (pack,'Rollback Paket','monat'), (draft,'Rollback Entwurf','jahr');
  update public.runa_membership_packages set listed=true where id=pack;
  insert into public.runa_membership_audio values (pack,paid_audio), (pack,pack_audio), (pack,scheduled_audio);
  if not public.runa_assign_membership(pack,'runa-pack-a@example.invalid',now()+interval '1 hour')
    or not public.runa_manage_audio_entitlement(paid_audio,'runa-pack-b@example.invalid',true) then
    raise exception 'Admin grant failed';
  end if;

  perform set_config('request.jwt.claim.sub',member_a::text,true);
  if public.runa_community_access() is distinct from true then raise exception 'Missing member a'; end if;
  if exists (select 1 from public.runa_membership_packages where id=draft)
    or not exists (select 1 from public.runa_playable_audio(pack_audio))
    or not exists (select 1 from public.runa_playable_audio(paid_audio))
    or not exists (select 1 from public.runa_playable_audio(free_audio))
    or exists (select 1 from public.runa_playable_audio(scheduled_audio)) then
    raise exception 'A package did not enforce visibility and included access';
  end if;

  perform set_config('request.jwt.claim.sub',member_b::text,true);
  if exists (select 1 from public.runa_membership_assignments where user_id=member_a)
    or public.runa_assign_membership(pack,'runa-pack-b@example.invalid',null)
    or exists (select 1 from public.runa_playable_audio(pack_audio))
    or not exists (select 1 from public.runa_playable_audio(paid_audio)) then
    raise exception 'Entitlements were exposed or an individual grant stopped working';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.pack_admin'),true);
  update public.runa_membership_packages set listed=false where id=pack;
  if public.runa_assign_membership(pack,'runa-pack-b@example.invalid',null) then
    raise exception 'Archived package accepted a new grant';
  end if;
  perform set_config('request.jwt.claim.sub',member_a::text,true);
  if not exists (select 1 from public.runa_playable_audio(pack_audio)) then
    raise exception 'Archiving stopped an existing entitlement';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.pack_admin'),true);
  update public.runa_membership_assignments set revoked_at=now() where package_id=pack and user_id=member_a;
  perform set_config('request.jwt.claim.sub',member_a::text,true);
  if exists (select 1 from public.runa_playable_audio(pack_audio)) then
    raise exception 'A revoked grant still played';
  end if;
end;
$tests$;
reset role;

update public.runa_membership_assignments
set revoked_at=null, starts_at=now()-interval '2 hours', expires_at=now()-interval '1 hour'
where package_id='ce31781c-3f3a-47a0-a168-fadd0c2b105e';
set local role authenticated;
select set_config('request.jwt.claim.sub','31c7d2d5-4d94-4bc6-8d42-53b63ef739b1',true) is not null;
do $tests$
begin
  if exists (select 1 from public.runa_playable_audio('23724dbd-a43d-4179-b19e-56fda41d62a1')) then
    raise exception 'An expired package still played';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as membership_packages_rollback, booking_mode from public.booking_security_settings where id=1;
