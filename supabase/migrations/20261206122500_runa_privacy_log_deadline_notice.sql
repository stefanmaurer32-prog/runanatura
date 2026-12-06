alter table public.runa_privacy_case_events
  drop constraint runa_privacy_case_events_event_type_check,
  add constraint runa_privacy_case_events_event_type_check check (
    event_type in ('intake', 'case_updated', 'identity_reviewed', 'report_draft_saved', 'report_approved', 'deadline_notice_logged')
  );

create function runa_privacy_internal.log_deadline_notice(p_case uuid, p_previous_due date, p_new_due date)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_status text;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;
  if p_previous_due is null or p_new_due is null or not pg_catalog.isfinite(p_new_due)
    or p_new_due <= p_previous_due then
    raise exception using errcode = '22023', message = 'A later deadline is required';
  end if;

  update public.runa_privacy_cases
  set due_on = p_new_due
  where id = p_case and status in ('received', 'in_review') and due_on = p_previous_due
  returning status into current_status;
  if not found then
    raise exception using errcode = '22023', message = 'Open case with matching deadline required';
  end if;

  insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
  values (p_case, auth.uid(), 'deadline_notice_logged', current_status, p_new_due);
end;
$function$;

revoke all on function runa_privacy_internal.log_deadline_notice(uuid, date, date)
  from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.log_deadline_notice(uuid, date, date) to authenticated;

create function public.runa_log_privacy_deadline_notice(p_case uuid, p_previous_due date, p_new_due date)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.log_deadline_notice(p_case, p_previous_due, p_new_due);
$function$;

revoke all on function public.runa_log_privacy_deadline_notice(uuid, date, date)
  from public, anon, authenticated, service_role;
grant execute on function public.runa_log_privacy_deadline_notice(uuid, date, date) to authenticated;
