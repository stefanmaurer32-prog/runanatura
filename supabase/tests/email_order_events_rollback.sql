begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  template uuid;
begin
  perform set_config('runa.email_order_admin',admin_id::text,true);
  perform set_config('runa.email_order_member',member_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.runa_email_templates(segment,draft)
    values ('shop','{"title":"QA Bestellungen","subject":"QA","body":"Test"}')
    returning id into template;
  perform set_config('runa.email_order_template',template::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  template uuid := current_setting('runa.email_order_template')::uuid;
  invalid record;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.email_order_admin'),true);
  insert into public.runa_email_schedule_rules (template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
  values
    (template,'Bestelleingang','order_placed','order_open',0,'hours'),
    (template,'Bisherige Zeitangabe','order_placed','order_open',-1,'days'),
    (template,'Zahlung erfasst','order_paid','order_completed',0,'minutes'),
    (template,'Anfrage geschlossen','order_cancelled','order_cancelled',2,'hours'),
    (template,'Kurserinnerung','course_start','booking_confirmed',-2,'hours');

  if (select count(*) from public.runa_email_schedule_rules where template_id=template)<>5 then
    raise exception 'expected new and legacy rules';
  end if;

  for invalid in
    select * from (values
      ('order_paid','order_open',0),('order_paid','order_completed',-1),
      ('order_cancelled','order_completed',0),('order_cancelled','order_cancelled',-1)
    ) as cases(event,condition,offset_amount)
  loop
    begin
      insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
        values (template,'Ungültige Kombination',invalid.event,invalid.condition,invalid.offset_amount,'hours');
      raise exception 'invalid combination accepted: %',invalid;
    exception when check_violation then null;
    end;
  end loop;

  perform set_config('request.jwt.claim.sub',current_setting('runa.email_order_member'),true);
  if exists (select 1 from public.runa_email_schedule_rules where template_id=template) then
    raise exception 'member can see administrative order rules';
  end if;
  begin
    insert into public.runa_email_schedule_rules(template_id,title,trigger_event,condition_key,offset_amount,offset_unit)
      values (template,'QA member','order_paid','order_completed',0,'hours');
    raise exception 'member can create order rules';
  exception when insufficient_privilege then null;
  end;
end;
$verify$;
select 'Order email events, existing rules, timing bounds and administrator access passed' as result;
rollback;
