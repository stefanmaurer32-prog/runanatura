alter table public.runa_email_schedule_rules
  drop constraint runa_email_schedule_rules_trigger_event_check,
  drop constraint runa_email_schedule_rules_check,
  add constraint runa_email_schedule_rules_trigger_event_check check (
    trigger_event in ('course_start','course_end','waitlist_expires','order_placed','order_paid','order_cancelled','member_confirmed')
  ),
  add constraint runa_email_schedule_rules_check check (
    (trigger_event='course_start' and condition_key='booking_confirmed')
    or (trigger_event='course_end' and condition_key='participation_confirmed')
    or (trigger_event='waitlist_expires' and condition_key='reservation_open')
    or (trigger_event='order_placed' and condition_key='order_open')
    or (trigger_event='order_paid' and condition_key='order_completed' and offset_amount >= 0)
    or (trigger_event='order_cancelled' and condition_key='order_cancelled' and offset_amount >= 0)
    or (trigger_event='member_confirmed' and condition_key='account_confirmed')
  );
