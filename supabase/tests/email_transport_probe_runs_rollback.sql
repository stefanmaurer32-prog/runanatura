begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  transactional uuid;
  marketing uuid;
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.runa_email_templates(segment,purpose,draft)
    values('eigene','transactional','{"title":"QA Versandprobe","subject":"Test","body":"Test"}') returning id into transactional;
  insert into public.runa_email_templates(segment,purpose,draft)
    values('eigene','marketing','{"title":"QA Marketing","subject":"Test","body":"Test"}') returning id into marketing;
  perform set_config('runa.probe_admin',admin_id::text,true);
  perform set_config('runa.probe_member',member_id::text,true);
  perform set_config('runa.probe_template',transactional::text,true);
  perform set_config('runa.probe_marketing',marketing::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  template uuid := current_setting('runa.probe_template')::uuid;
  marketing uuid := current_setting('runa.probe_marketing')::uuid;
begin
  if has_table_privilege('anon','public.runa_email_transport_probe_runs','SELECT')
     or has_table_privilege('service_role','public.runa_email_transport_probe_runs','SELECT')
     or has_table_privilege('authenticated','public.runa_email_transport_probe_runs','UPDATE')
     or has_table_privilege('authenticated','public.runa_email_transport_probe_runs','DELETE')
     or has_column_privilege('authenticated','public.runa_email_transport_probe_runs','recorded_by','INSERT') then
    raise exception 'Probe run privileges allow an unintended read, change, or impersonation';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.probe_admin'),true);
  insert into public.runa_email_transport_probe_runs
    (template_id,template_revision,version,scenario,result_code,http_status,retry_after)
  values(template,1,'draft','accepted','accepted',201,null),
    (template,1,'draft','throttled','throttled',429,30),
    (template,1,'draft','timeout','uncertain',null,null);
  if (select count(*) from public.runa_email_transport_probe_runs r where r.template_id=template and r.recorded_by=auth.uid())<>3 then
    raise exception 'Admin could not record or read probe results';
  end if;
  begin
    insert into public.runa_email_transport_probe_runs(template_id,template_revision,version,scenario,result_code,http_status)
      values(template,1,'draft','rejected','rejected',201);
    raise exception 'A provider rejection accepted a success code';
  exception when check_violation then null;
  end;
  begin
    insert into public.runa_email_transport_probe_runs(template_id,template_revision,version,scenario,result_code,http_status)
      values(template,2,'draft','accepted','accepted',201);
    raise exception 'A mismatched template revision was recorded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.runa_email_transport_probe_runs(template_id,template_revision,version,scenario,result_code,http_status)
      values(template,1,'released','accepted','accepted',201);
    raise exception 'A release test was recorded for an unreleased template';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.runa_email_transport_probe_runs(template_id,template_revision,version,scenario,result_code,http_status)
      values(marketing,1,'draft','accepted','accepted',201);
    raise exception 'A marketing template entered the transactional probe history';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.probe_member'),true);
  if exists(select 1 from public.runa_email_transport_probe_runs r where r.template_id=template) then
    raise exception 'A member could see probe history';
  end if;
  begin
    insert into public.runa_email_transport_probe_runs(template_id,template_revision,version,scenario,result_code,http_status)
      values(template,1,'draft','accepted','accepted',201);
    raise exception 'A member could record a probe';
  exception when insufficient_privilege then null;
  end;
end;
$verify$;
select 'Probe history roles, revision, transactional scope and result constraints passed' as result;
rollback;
