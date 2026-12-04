-- Guest transfer IDs, private results and publication revisions. All fixtures roll back.
begin;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
  ('73a30579-6bd0-4172-a281-653a8455dece','runa-transfer-a@example.invalid',now(),false),
  ('af1f3880-52e8-4b9d-8603-8aab57ba2a5e','runa-transfer-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
  ('73a30579-6bd0-4172-a281-653a8455dece','member'),
  ('af1f3880-52e8-4b9d-8603-8aab57ba2a5e','member');

set local role authenticated;
do $test$
declare
  a text:='73a30579-6bd0-4172-a281-653a8455dece';
  b text:='af1f3880-52e8-4b9d-8603-8aab57ba2a5e';
  transfer uuid:='a2eaa0cd-17f4-43cc-ba59-e51afab3e9ef';
  rev integer;
  snapshot jsonb:='{"title":"Vorgemerkte Auswertung","themes":[],"goals":[],"suggestedGoals":[]}';
begin
  perform set_config('request.jwt.claim.sub',a,true);
  if public.runa_community_access() is distinct from true then raise exception 'Missing transfer member'; end if;
  select source_revision into strict rev from public.runa_compass_publications where slug='natur-kompass' and visible;
  insert into public.runa_compass_results(id,slug,source_revision,summary) values(transfer,'natur-kompass',rev,snapshot)
    on conflict(id) do nothing;
  if not found then raise exception 'First transfer was not saved'; end if;
  insert into public.runa_compass_results(id,slug,source_revision,summary) values(transfer,'natur-kompass',rev,snapshot)
    on conflict(id) do nothing;
  if found or not exists(select 1 from public.runa_compass_results r where r.id=transfer and r.user_id=a::uuid and r.summary=snapshot)
    then raise exception 'Retry did not preserve the existing private result'; end if;

  perform set_config('request.jwt.claim.sub',b,true);
  insert into public.runa_compass_results(id,slug,source_revision,summary) values(transfer,'natur-kompass',rev,snapshot)
    on conflict(id) do nothing;
  if found or exists(select 1 from public.runa_compass_results r where r.id=transfer)
    then raise exception 'A second account claimed or read an existing result'; end if;

  begin
    insert into public.runa_compass_results(id,slug,source_revision,summary) values(gen_random_uuid(),'natur-kompass',rev+1,snapshot);
    raise exception 'A stale or unverified compass revision was saved';
  exception when insufficient_privilege then null;
  end;
end;
$test$;
reset role;
set local role anon;
do $anon$
begin
  if has_column_privilege('public.runa_compass_results','id','INSERT')
    or has_table_privilege('public.runa_compass_results','SELECT') then
    raise exception 'Guest result table permissions are too broad';
  end if;
end;
$anon$;
reset role;
rollback;
select 'passed' as compass_transfer_rollback,booking_mode from public.booking_security_settings where id=1;
