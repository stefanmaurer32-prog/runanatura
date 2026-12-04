create table public.runa_email_schedule_rules (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.runa_email_templates(id),
  offer_id uuid references public.offers(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 100),
  trigger_event text not null check (trigger_event in ('course_start','course_end','waitlist_expires','order_placed','member_confirmed')),
  condition_key text not null check (
    (trigger_event='course_start' and condition_key='booking_confirmed')
    or (trigger_event='course_end' and condition_key='participation_confirmed')
    or (trigger_event='waitlist_expires' and condition_key='reservation_open')
    or (trigger_event='order_placed' and condition_key='order_open')
    or (trigger_event='member_confirmed' and condition_key='account_confirmed')
  ),
  offset_amount smallint not null check (offset_amount between -365 and 365),
  offset_unit text not null check (offset_unit in ('minutes','hours','days')),
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now(),
  check (offer_id is null or trigger_event in ('course_start','course_end','waitlist_expires'))
);
create index runa_email_schedule_rule_template on public.runa_email_schedule_rules(template_id);
create index runa_email_schedule_rule_offer on public.runa_email_schedule_rules(offer_id) where offer_id is not null;
alter table public.runa_email_schedule_rules enable row level security;
revoke all on public.runa_email_schedule_rules from public,anon,authenticated,service_role;
grant select,delete on public.runa_email_schedule_rules to authenticated;
grant insert (template_id,offer_id,title,trigger_event,condition_key,offset_amount,offset_unit),
  update (template_id,offer_id,title,trigger_event,condition_key,offset_amount,offset_unit)
  on public.runa_email_schedule_rules to authenticated;
create policy runa_email_schedule_rule_admin on public.runa_email_schedule_rules for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create function runa_member_access.bump_email_rule_revision()
returns trigger
language plpgsql security invoker set search_path=''
as $function$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$function$;
revoke all on function runa_member_access.bump_email_rule_revision() from public,anon,authenticated,service_role;
create trigger runa_email_schedule_rule_revision before update on public.runa_email_schedule_rules
  for each row execute function runa_member_access.bump_email_rule_revision();
