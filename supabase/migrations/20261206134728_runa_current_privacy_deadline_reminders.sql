create view public.runa_current_privacy_deadline_reminders
with (security_invoker = true)
as
select r.case_id, r.days_relative, r.queued_at
from public.runa_privacy_deadline_reminders r
join public.runa_privacy_cases c on c.id = r.case_id and c.due_on = r.due_on
where c.status in ('received', 'in_review');

revoke all on public.runa_current_privacy_deadline_reminders from public, anon, authenticated, service_role;
grant select on public.runa_current_privacy_deadline_reminders to authenticated;
