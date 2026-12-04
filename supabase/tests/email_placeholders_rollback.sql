begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  perform set_config('runa.email_placeholder_admin',admin_id::text,true);
  perform set_config('runa.email_placeholder_member',member_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
end;
$fixtures$;
set local role authenticated;
do $verify$
declare
  settings jsonb := '{"key":"qa_angebot","label":"QA-Angebot","description":"","source":"fixed","kind":"link","segments":["kurse"],"sample":"https://beispiel.example/kurs","fixed_value":"/angebote","on_missing":"block","fallback":"","archived":false}';
  placeholder uuid;
  template uuid;
  builtin public.runa_email_placeholders;
  original_count integer;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_placeholder_admin'),true);
  select count(*) into original_count from public.runa_email_placeholders p where p.builtin;
  if original_count <> 22 then raise exception 'legacy placeholder seed missing'; end if;
  placeholder := public.runa_save_email_placeholder(null,null,settings);
  insert into public.runa_email_templates(segment,draft) values
    ('kurse','{"title":"QA","subject":"{{qa_angebot}}","body":"Test"}') returning id into template;
  insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
    values (template,'QA-Regel','course_start','booking_confirmed',-1,'days');

  settings := settings || '{"key":"qa_kurs"}';
  perform public.runa_save_email_placeholder(placeholder,1,settings);
  if not exists (select 1 from public.runa_email_placeholders p where p.id=placeholder and p.key='qa_kurs'
    and p.aliases=array['qa_angebot'] and p.revision=2) then raise exception 'rename did not preserve original key'; end if;
  if not exists (select 1 from public.runa_email_placeholder_usage(placeholder) u where u.template_id=template
    and u.in_draft and u.in_history and u.rule_titles=array['QA-Regel']) then raise exception 'alias usage or scheduled rule missing'; end if;

  begin
    perform public.runa_save_email_placeholder(null,null,settings || '{"key":"qa_angebot"}');
    raise exception 'reserved alias accepted';
  exception when raise_exception then if sqlerrm <> 'placeholder_key_taken' then raise; end if; end;
  begin
    perform public.runa_save_email_placeholder(placeholder,1,settings);
    raise exception 'outdated revision accepted';
  exception when raise_exception then if sqlerrm <> 'placeholder_revision' then raise; end if; end;
  begin
    perform public.runa_save_email_placeholder(placeholder,2,settings || '{"archived":true}');
    raise exception 'archive accepted for used placeholder';
  exception when raise_exception then if sqlerrm <> 'placeholder_in_use' then raise; end if; end;
  begin
    perform public.runa_save_email_placeholder(placeholder,2,settings || '{"segments":["shop"]}');
    raise exception 'scope rejected a current template';
  exception when raise_exception then if sqlerrm <> 'placeholder_in_use' then raise; end if; end;

  select p.* into builtin from public.runa_email_placeholders p where p.key='passwortlink';
  begin
    perform public.runa_save_email_placeholder(builtin.id,builtin.revision,settings || '{"key":"passwortlink"}');
    raise exception 'personal source could be overwritten';
  exception when raise_exception then if sqlerrm <> 'placeholder_builtin_source' then raise; end if; end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.email_placeholder_member'),true);
  if exists (select 1 from public.runa_email_placeholders) or exists(select 1 from public.runa_email_placeholder_usage(placeholder)) then
    raise exception 'non-admin could read definitions or references';
  end if;
  begin
    perform public.runa_save_email_placeholder(null,null,settings);
    raise exception 'non-admin could mutate registry';
  exception when insufficient_privilege then null; end;
  if has_table_privilege('authenticated','public.runa_email_placeholders','UPDATE')
    or has_function_privilege('anon','public.runa_save_email_placeholder(uuid,integer,jsonb)','EXECUTE') then
    raise exception 'registry access grants are too broad';
  end if;
end;
$verify$;
select 'Email placeholder access, seed, rename, usage and safeguards passed' as result;
rollback;
