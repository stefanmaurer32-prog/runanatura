begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  perform set_config('runa.email_admin',admin_id::text,true);
  perform set_config('runa.email_member',member_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
end;
$fixtures$;
set local role authenticated;
do $verify$
declare
  template uuid;
  affected integer;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_member'),true);
  if exists(select 1 from public.runa_email_templates) or exists(select 1 from public.runa_email_template_versions) then
    raise exception 'A normal member can read the admin email library';
  end if;
  begin
    insert into public.runa_email_templates(segment,draft) values('eigene','{"title":"QA","subject":"","body":""}');
    raise exception 'A normal member can create a template';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.email_admin'),true);
  if (select count(*) from public.runa_email_templates where event_key is not null) < 45
     or exists(select 1 from public.runa_email_templates where released is not null)
     or not exists(select 1 from public.runa_email_templates
       where event_key='kurs_google_bewertung' and purpose='marketing' and draft->>'buttonUrl'='{{google_bewertungslink}}')
     or not exists(select 1 from public.runa_email_templates
       where event_key='kurs_teilnahmedank' and purpose='transactional' and draft->>'buttonUrl'='{{dankeschoen_link}}') then
    raise exception 'Starter drafts or independent review and thank-you templates are missing';
  end if;

  insert into public.runa_email_templates(segment,draft) values('eigene','{"title":"QA","subject":"Erste Fassung","body":"Erster Text"}')
  returning id into template;
  update public.runa_email_templates set draft='{"title":"QA","subject":"Zweite Fassung","body":"Zweiter Text"}' where id=template and revision=1;
  update public.runa_email_templates set draft='{"title":"Falsch","subject":"","body":""}' where id=template and revision=1;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Stale template edit was accepted'; end if;
  update public.runa_email_templates set released=draft where id=template and revision=2;
  update public.runa_email_templates set draft=(select draft from public.runa_email_template_versions
    where template_id=template and revision=1) where id=template and revision=3;
  if not exists (select 1 from public.runa_email_templates where id=template and revision=4
      and draft->>'subject'='Erste Fassung' and released->>'subject'='Zweite Fassung')
    or (select count(*) from public.runa_email_template_versions where template_id=template)<>3 then
    raise exception 'Editing, release or version restoration lost a historical version';
  end if;
  update public.runa_email_templates set released=null,trashed_at=now() where id=template and revision=4;
  update public.runa_email_templates set trashed_at=null where id=template and revision=5;
  if not exists(select 1 from public.runa_email_templates where id=template and revision=6 and released is null and trashed_at is null)
    or has_table_privilege('authenticated','public.runa_email_template_versions','INSERT')
    or has_table_privilege('authenticated','public.runa_email_templates','DELETE') then
    raise exception 'Trash recovery retained release or client can directly rewrite history';
  end if;
end;
$verify$;
select 'Email draft permissions, starter templates, revisions, release and recoverable trash passed' as result;
rollback;
