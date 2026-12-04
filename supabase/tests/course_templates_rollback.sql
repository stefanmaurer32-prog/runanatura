begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.templates_admin',admin_id::text,true);
  perform set_config('runa.templates_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  source text := gen_random_uuid()::text;
  template text := gen_random_uuid()::text;
  admin_id uuid := current_setting('runa.templates_admin')::uuid;
  member_id uuid := current_setting('runa.templates_member')::uuid;
begin
  if has_column_privilege('authenticated','public.runa_course_drafts','is_template','UPDATE') then
    raise exception 'A template can be converted in place';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into public.runa_course_drafts(slug,title,summary,body) values(source,'QA Entwurf','','Bestehender Inhalt');
  insert into public.runa_course_drafts(slug,title,summary,body,is_template)
    values(template,'QA Vorlage','','Geschützter Vorlageninhalt',true);
  update public.runa_course_drafts set title='Geänderte QA Vorlage',revision=2 where slug=template;
  if public.runa_set_course_publication(template,2,true) or not public.runa_set_course_publication(source,1,true) then
    raise exception 'A template was published or a regular draft cannot publish';
  end if;
  begin
    insert into public.runa_course_publications(slug,title,summary,body)
      values (template,'QA Falsche Veröffentlichung','','Geschützter Vorlageninhalt');
    raise exception 'A template was accepted directly as a publication';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_drafts where slug=template)
     or exists(select 1 from public.runa_course_catalog(template))
     or not exists(select 1 from public.runa_course_catalog(source) where can_open) then
    raise exception 'A private template is readable or the normal catalogue was affected';
  end if;
end;
$verify$;
select 'Course template editing, publication protection and existing catalogue passed' as result;
rollback;
