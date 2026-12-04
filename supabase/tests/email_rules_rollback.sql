begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  template uuid;
begin
  perform set_config('runa.email_rule_admin',admin_id::text,true);
  perform set_config('runa.email_rule_member',member_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.runa_email_templates(segment,draft) values ('eigene','{"title":"QA","subject":"Erinnerung","body":"Test"}')
  returning id into template;
  perform set_config('runa.email_rule_template',template::text,true);
end;
$fixtures$;
set local role authenticated;
do $verify$
declare
  template uuid := current_setting('runa.email_rule_template')::uuid;
  rule_id uuid;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_rule_admin'),true);
  insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
  values (template,'Zwei Stunden vorher','course_start','booking_confirmed',-2,'hours') returning id into rule_id;
  insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
  values (template,'Drei Tage vorher','course_start','booking_confirmed',-3,'days');
  begin
    insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
    values (template,'Falsche Bedingung','course_end','booking_confirmed',0,'days');
    raise exception 'A rule accepted a missing participation check';
  exception when check_violation then null;
  end;
  update public.runa_email_schedule_rules set offset_amount=-1 where id=rule_id and revision=1;
  if (select count(*) from public.runa_email_schedule_rules where template_id=template)<>2
     or not exists(select 1 from public.runa_email_schedule_rules where id=rule_id and revision=2 and offset_amount=-1) then
    raise exception 'Multiple offsets or revision failed';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_rule_member'),true);
  if exists(select 1 from public.runa_email_schedule_rules where template_id=template) then
    raise exception 'Member can read rules';
  end if;
  delete from public.runa_email_schedule_rules where id=rule_id;
  if found then raise exception 'Member can delete rules'; end if;
end;
$verify$;
select 'Email rule access, event conditions and separate reminders passed' as result;
rollback;
