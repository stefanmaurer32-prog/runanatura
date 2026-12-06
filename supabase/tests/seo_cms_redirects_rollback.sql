-- Test with synthetic CMS records and users. All changes are rolled back.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1), true);
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('29016f16-29c9-42c6-be18-a783ba7eea1a','runa-redirection@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values ('29016f16-29c9-42c6-be18-a783ba7eea1a','member');

insert into public.cms_pages(id,title,slug,status,seo_title,seo_description)
values ('937c1031-6bc1-4dd4-9d8d-2ce3d20efbc0','Technisches Testziel','runa-seo-umleitung-ziel','draft','',''),
       ('153f1e09-d10b-4301-82f5-b178111ebf9b','Zweites technisches Testziel','runa-seo-umleitung-ziel-zwei','draft','','');

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('runa.test_admin'),true);
select public.cms_publish_page('937c1031-6bc1-4dd4-9d8d-2ce3d20efbc0');
select public.cms_publish_page('153f1e09-d10b-4301-82f5-b178111ebf9b');
insert into public.runa_cms_redirects(source_slug,target_slug,permanent,active) values
  ('runa-seo-umleitung-alt','runa-seo-umleitung-ziel',true,true),
  ('runa-seo-umleitung-inaktiv','runa-seo-umleitung-ziel',false,false),
  ('runa-seo-umleitung-ohne-ziel','runa-seo-umleitung-fehlt',false,true),
  ('runa-seo-umleitung-ziel','runa-seo-umleitung-ziel-zwei',false,true);

select set_config('request.jwt.claim.sub','29016f16-29c9-42c6-be18-a783ba7eea1a',true);
do $test$
begin
  update public.runa_cms_redirects set active=false where source_slug='runa-seo-umleitung-alt';
  if found then raise exception 'Member changed a redirect'; end if;
end;
$test$;

reset role;
set local role anon;
do $test$
declare
  visible_count integer;
begin
  select count(source_slug) into visible_count
  from public.runa_cms_redirects where source_slug like 'runa-seo-umleitung-%';
  if visible_count <> 1 or not exists(select source_slug from public.runa_cms_redirects
    where source_slug='runa-seo-umleitung-alt' and target_slug='runa-seo-umleitung-ziel' and permanent)
  then raise exception 'Only the active redirect between an unused address and a publication should be visible'; end if;
end;
$test$;

reset role;
rollback;
