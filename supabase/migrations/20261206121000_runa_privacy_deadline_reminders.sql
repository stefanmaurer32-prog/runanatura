create table public.runa_privacy_deadline_reminders (
  case_id uuid not null references public.runa_privacy_cases(id) on delete cascade,
  due_on date not null,
  days_relative smallint not null check (days_relative in (-14, -7, -3, -1, 1)),
  queued_at timestamptz not null default now(),
  primary key (case_id, due_on, days_relative)
);

alter table public.runa_privacy_deadline_reminders enable row level security;
revoke all on public.runa_privacy_deadline_reminders from public, anon, authenticated, service_role;
grant select on public.runa_privacy_deadline_reminders to authenticated;

create policy runa_privacy_deadline_reminders_admin_read
  on public.runa_privacy_deadline_reminders for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create function runa_privacy_internal.queue_deadline_reminders(p_today date)
returns integer
language sql
set search_path = ''
as $function$
  with inserted as (
    insert into public.runa_privacy_deadline_reminders (case_id, due_on, days_relative)
    select c.id, c.due_on, event.days_relative
    from public.runa_privacy_cases c
    cross join (values (-14), (-7), (-3), (-1), (1)) event(days_relative)
    where c.status in ('received', 'in_review')
      and c.received_on <= p_today
      and (
        (event.days_relative < 0 and c.due_on = p_today - event.days_relative)
        or (event.days_relative = 1 and c.due_on < p_today)
      )
    on conflict (case_id, due_on, days_relative) do nothing
    returning case_id
  )
  select count(*)::integer from inserted;
$function$;

revoke all on function runa_privacy_internal.queue_deadline_reminders(date)
  from public, anon, authenticated, service_role;

insert into public.runa_email_templates (segment, event_key, purpose, draft)
select 'eigene', 'privacy_deadline_admin', 'transactional',
  pg_catalog.jsonb_build_object(
    'title', 'Datenschutz: Fristenerinnerung',
    'subject', 'Frist für ein Datenschutzbegehren prüfen',
    'body', E'Für ein offenes Datenschutzbegehren ist eine Fristenerinnerung fällig. Prüfe die Fristen in der geschützten Datenschutzverwaltung.\n\nRuna Natura',
    'senderName', 'Runa Natura'
  )
where not exists (select 1 from public.runa_email_templates where event_key = 'privacy_deadline_admin');

select cron.schedule(
  'runa-privacy-deadline-reminders',
  '5 * * * *',
  $cron$
    select runa_privacy_internal.queue_deadline_reminders(
      (now() at time zone 'Europe/Zurich')::date
    );
  $cron$
);
