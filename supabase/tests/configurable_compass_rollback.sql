-- All fixture writes are reverted.
begin;
select set_config('runa.compass_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('eceddb5b-a0b5-440c-8926-a4575d2ca570','runa-kompass-test@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('eceddb5b-a0b5-440c-8926-a4575d2ca570','member');

set local role anon;
do $tests$
begin
 if not exists(select 1 from public.runa_compass_publications where slug='natur-kompass' and audience='public' and visible)
   or has_table_privilege('anon','public.runa_compass_drafts','select')
   or has_function_privilege('anon','public.runa_publish_compass(text,integer,boolean)','execute') then
    raise exception 'Public compass and draft permissions are inconsistent';
 end if;
end;
$tests$;
reset role;

set local role authenticated;
do $tests$
declare
  pack uuid := 'ca6da004-f748-4e85-a133-7a630ed40cc8';
  subscriber text := 'eceddb5b-a0b5-440c-8926-a4575d2ca570';
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.compass_admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;

  insert into public.runa_membership_packages(id,name,billing_period) values(pack,'Rollback Kompasspaket','monat');
  update public.runa_membership_packages set listed=true where id=pack;
  insert into public.runa_compass_drafts(slug,definition,audience,package_id)
  select 'rollback-kompass',definition,'package',pack from public.runa_compass_drafts where slug='natur-kompass';

  if not public.runa_publish_compass('rollback-kompass',1,true) then raise exception 'Publication failed'; end if;
  update public.runa_compass_drafts set definition=jsonb_set(definition,'{title}','"Unveröffentlichter Titel"'),revision=2
  where slug='rollback-kompass';
  if not exists(select 1 from public.runa_compass_publications where slug='rollback-kompass' and source_revision=1
    and definition->>'title' <> 'Unveröffentlichter Titel') then raise exception 'Saving a draft changed the public definition'; end if;
  if public.runa_publish_compass('rollback-kompass',1,true) then raise exception 'A stale revision was published'; end if;

  perform set_config('request.jwt.claim.sub',subscriber,true);
  if exists(select 1 from public.runa_compass_drafts where slug='rollback-kompass')
    or exists(select 1 from public.runa_compass_publications where slug='rollback-kompass')
    or public.runa_publish_compass('rollback-kompass',2,true) then
    raise exception 'An unassigned member could access or publish a compass';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.compass_admin'),true);
  if not public.runa_assign_membership(pack,'runa-kompass-test@example.invalid',now()+interval '1 day') then raise exception 'Assignment failed'; end if;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if not exists(select 1 from public.runa_compass_publications where slug='rollback-kompass') then
    raise exception 'Assigned member cannot use the compass';
  end if;

  insert into public.runa_compass_results(slug,source_revision,summary)
  values('rollback-kompass',1,'{"title":"Private Testauswertung","themes":[],"goals":[]}');
  if not exists(select 1 from public.runa_compass_results where slug='rollback-kompass') then
    raise exception 'The owner cannot access a saved result';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.compass_admin'),true);
  if exists(select 1 from public.runa_compass_results where slug='rollback-kompass') then
    raise exception 'An admin can read a member result';
  end if;
  if not public.runa_publish_compass('rollback-kompass',2,false) then raise exception 'Disable failed'; end if;
  perform set_config('request.jwt.claim.sub',subscriber,true);
  if exists(select 1 from public.runa_compass_publications where slug='rollback-kompass') then
    raise exception 'Disabled compass visible';
  end if;
end;
$tests$;
reset role;
rollback;
select 'passed' as configurable_compass_rollback, booking_mode from public.booking_security_settings where id=1;
