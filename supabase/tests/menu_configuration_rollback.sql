-- Site snapshot migrations and visibility are exercised in a transaction which is rolled back.
begin;
select set_config('runa.menu_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;
select set_config('runa.menu_member',(select user_id::text from public.user_roles where role='member' limit 1),true) is not null;
insert into public.runa_membership_packages(id,name,billing_period) values
  ('df1b11c0-d04f-4f4a-a3c6-df429c02b5bc','Menü Testpaket','einmalig'),
  ('92a33030-9af4-4e4c-be82-129548343d31','Menü Testpaket abgelaufen','einmalig');
insert into public.runa_membership_assignments(package_id,user_id,email,starts_at,expires_at) values
  ('df1b11c0-d04f-4f4a-a3c6-df429c02b5bc',current_setting('runa.menu_member')::uuid,'menu-fixture@example.invalid',now()-interval '1 hour',null),
  ('92a33030-9af4-4e4c-be82-129548343d31',current_setting('runa.menu_member')::uuid,'menu-fixture@example.invalid',now()-interval '2 hours',now()-interval '1 hour');

set local role authenticated;
do $workflow$
declare
  initial public.cms_menu_configuration;
  result jsonb;
  definition jsonb;
  live jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.menu_admin'),true);
  select * into strict initial from public.cms_menu_configuration where id;
  if public.is_admin() is distinct from true
    or not exists(select 1 from jsonb_array_elements(initial.published->'items') i
      where i->>'url'='/impressum' and i->'placements'?'footer') then
    raise exception 'Missing admin or preserved legacy footer';
  end if;

  select jsonb_build_object('mobileMode','custom','items',jsonb_agg(jsonb_build_object(
    'id',e.id,'label',e.label,'url',e.url,'audience',e.audience,'packageId',e.package_id,'active',e.active,
    'icon','none','devices',jsonb_build_array('desktop','tablet','phone'),'placements',e.placements
  ))) into definition from (values
    ('10000000-0000-4000-8000-000000000010','Test öffentlich','/test-all','all',null,true,'{"main":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000011','Test Gast','/test-guest','guest',null,true,'{"hamburger":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000012','Test Mitglied','/test-member','member',null,true,'{"footer":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000013','Test Paket','/test-package','package','df1b11c0-d04f-4f4a-a3c6-df429c02b5bc',true,'{"mobile":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000014','Test Kind','/test-child','all',null,true,'{"mobile":{"order":1,"parentId":"10000000-0000-4000-8000-000000000013"}}'::jsonb),
    ('10000000-0000-4000-8000-000000000015','Test abgelaufen','/test-expired','package','92a33030-9af4-4e4c-be82-129548343d31',true,'{"main":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000016','Test inaktiv','/test-inactive','all',null,false,'{"main":{"order":1,"parentId":null}}'::jsonb),
    ('10000000-0000-4000-8000-000000000017','Test unplatziert','/test-unassigned','all',null,true,'{}'::jsonb),
    ('10000000-0000-4000-8000-000000000018','Test Mitgliederbereich','/test-protected-area','all',null,true,'{"members":{"order":1,"parentId":null}}'::jsonb)
  ) e(id,label,url,audience,package_id,active,placements);
  result:=public.cms_update_site_menu('save',initial.revision,initial.version,definition);
  if result->>'status' is distinct from 'ok' or public.cms_read_site_menu()::text like '%/test-all%' then
    raise exception 'Saving a menu draft changed the live navigation';
  end if;
  if public.cms_update_site_menu('publish',initial.revision,initial.version,null)->>'status' is distinct from 'conflict' then
    raise exception 'A stale client changed the menu';
  end if;
  result:=public.cms_update_site_menu('publish',initial.revision+1,initial.version,null);
  if result->>'status' is distinct from 'ok' or (result->'state'->>'version')::integer<>initial.version+1 then
    raise exception 'Publication failed: %',result->>'status';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.menu_member'),true);
  if exists(select 1 from public.cms_menu_configuration) or public.cms_update_site_menu('restore',initial.revision+1,initial.version+1,null)->>'status' is distinct from 'denied' then
    raise exception 'Member accessed the private menu editor';
  end if;
  live:=public.cms_read_site_menu();
  if live->>'mobileMode' is distinct from 'custom'
    or not live->'items' @> '[{"url":"/test-all"},{"url":"/test-member"},{"url":"/test-package"},{"url":"/test-child"},{"url":"/test-protected-area"}]'::jsonb
    or live::text ~ '/test-(guest|expired|inactive|unassigned)' or live::text like '%df1b11c0-d04f-4f4a-a3c6-df429c02b5bc%' then
    raise exception 'Member-targeted navigation is incorrect';
  end if;
  perform set_config('request.jwt.claim.sub','',true);
  live:=public.cms_read_site_menu();
  if not live->'items' @> '[{"url":"/test-all"},{"url":"/test-guest"}]'::jsonb
    or live::text ~ '/test-(member|package|child|expired|inactive|unassigned|protected-area)' then
    raise exception 'Guest navigation exposed ineligible entries';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.menu_admin'),true);
  result:=public.cms_update_site_menu('restore',initial.revision+1,initial.version+1,null);
  if result->>'status' is distinct from 'ok' or result->'state'->'draft' is distinct from initial.published
    or result->'state'->'published' is distinct from definition then
    raise exception 'Restoring the previous version did not create a separate draft';
  end if;
  result:=public.cms_update_site_menu('publish',initial.revision+2,initial.version+1,null);
  if result->>'status' is distinct from 'ok' or result->'state'->'published' is distinct from initial.published then
    raise exception 'The previous navigation could not be reinstated';
  end if;
end;
$workflow$;
reset role;
set local role anon;
do $guest$
begin
  if public.cms_read_site_menu() is null
    or has_table_privilege('public.cms_menu_configuration','SELECT')
    or has_function_privilege('public.cms_update_site_menu(text,integer,integer,jsonb)','EXECUTE') then
    raise exception 'Incorrect anonymous permissions';
  end if;
end;
$guest$;
reset role;
rollback;
select 'passed' as menu_configuration_rollback,booking_mode from public.booking_security_settings where id=1;
