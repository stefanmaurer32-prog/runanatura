begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  unrelated_id uuid := gen_random_uuid();
  template uuid;
begin
  perform set_config('runa.email_member_admin',admin_id::text,true);
  perform set_config('runa.email_member_customer',member_id::text,true);
  perform set_config('runa.email_member_pending',pending_id::text,true);
  perform set_config('runa.email_member_unrelated',unrelated_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now()-interval '1 day',false),
    (pending_id,pending_id||'@example.invalid',null,false),
    (unrelated_id,unrelated_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member'),(pending_id,'member');
  insert into public.runa_email_templates(segment,draft)
    values ('mitglieder','{"title":"QA Mitglieder","subject":"QA","body":"Test"}')
    returning id into template;
  perform set_config('runa.email_member_template',template::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  customer uuid := current_setting('runa.email_member_customer')::uuid;
  pending uuid := current_setting('runa.email_member_pending')::uuid;
  unrelated uuid := current_setting('runa.email_member_unrelated')::uuid;
  template uuid := current_setting('runa.email_member_template')::uuid;
  invalid record;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_member_admin'),true);
  if not exists(select 1 from public.runa_email_preview_member(customer,null)
    where user_id=customer and confirmed_at is not null and has_access) then raise exception 'confirmed account missing'; end if;
  if not exists(select 1 from public.runa_email_preview_member(null,' '||upper(pending||'@example.invalid')||' ')
    where user_id=pending and confirmed_at is null) then raise exception 'exact pending account lookup failed'; end if;
  if exists(select 1 from public.runa_email_preview_member(unrelated,null))
     or exists(select 1 from public.runa_email_preview_member(null,null))
     or exists(select 1 from public.runa_email_preview_member(customer,pending||'@example.invalid'))
     or exists(select 1 from public.runa_email_preview_member(null,'%@example.invalid')) then
    raise exception 'account lookup crossed its designated scope';
  end if;

  insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
  values (template,'Konto bestätigt','member_confirmed','account_confirmed',0,'minutes'),
    (template,'Mitgliedschaft beginnt','membership_started','membership_active',0,'hours'),
    (template,'Mitgliedschaft endet','membership_expiring','membership_ends',-7,'days'),
    (template,'Zugang entzogen','membership_revoked','membership_revoked',0,'minutes'),
    (template,'Alte Bestellregel','order_placed','order_open',-1,'days');
  if (select count(*) from public.runa_email_schedule_rules where template_id=template)<>5 then
    raise exception 'new or legacy rules missing';
  end if;
  for invalid in select * from (values
    ('membership_started','membership_active',-1),('membership_expiring','membership_ends',1),
    ('membership_revoked','membership_revoked',-1),('membership_revoked','membership_active',0)
  ) as cases(event,condition,amount)
  loop
    begin
      insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
        values(template,'Ungültig',invalid.event,invalid.condition,invalid.amount,'hours');
      raise exception 'Invalid membership rule accepted: %',invalid;
    exception when check_violation then null;
    end;
  end loop;

  if has_function_privilege('anon','public.runa_email_preview_member(uuid,text)','EXECUTE') then
    raise exception 'anonymous account lookup is available';
  end if;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  begin
    perform public.runa_email_preview_member(customer,null);
    raise exception 'member has administrative account lookup';
  exception when insufficient_privilege then null;
  end;
end;
$verify$;
select 'Membership email rules, account scope, privacy and legacy rules passed' as result;
rollback;
