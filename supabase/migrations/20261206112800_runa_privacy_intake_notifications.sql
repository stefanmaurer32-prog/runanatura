create table public.runa_privacy_intake_notifications (
  case_id uuid not null references public.runa_privacy_cases(id),
  event_key text not null check (event_key in ('privacy_intake_customer', 'privacy_intake_admin')),
  queued_at timestamptz not null default now(),
  primary key (case_id, event_key)
);

alter table public.runa_privacy_intake_notifications enable row level security;
revoke all on public.runa_privacy_intake_notifications from public, anon, authenticated, service_role;
grant select on public.runa_privacy_intake_notifications to authenticated;

create policy runa_privacy_intake_notifications_admin_read on public.runa_privacy_intake_notifications
  for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create function runa_privacy_internal.prepare_intake_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.runa_privacy_intake_notifications (case_id, event_key)
  values (new.id, 'privacy_intake_customer'), (new.id, 'privacy_intake_admin');
  return new;
end;
$function$;

revoke all on function runa_privacy_internal.prepare_intake_notifications() from public, anon, authenticated, service_role;
create trigger runa_privacy_intake_notifications_prepare
  after insert on public.runa_privacy_cases
  for each row when (new.intake_channel in ('account', 'public_form'))
  execute function runa_privacy_internal.prepare_intake_notifications();

insert into public.runa_email_templates (segment, event_key, purpose, draft)
select 'eigene', event_key, 'transactional',
  pg_catalog.jsonb_build_object('title', title, 'subject', subject, 'body', body, 'senderName', 'Runa Natura')
from (values
  ('privacy_intake_customer', 'Datenschutz: Eingangsbestätigung', 'Dein Datenschutzbegehren ist eingegangen',
    E'Hallo\n\nRuna Natura hat dein Datenschutzbegehren erhalten. Wir prüfen den Eingang und melden uns zum weiteren Ablauf.\n\nRuna Natura'),
  ('privacy_intake_admin', 'Datenschutz: Interne Eingangsmeldung', 'Neues Datenschutzbegehren',
    E'Ein neues Datenschutzbegehren ist eingegangen. Öffne die Datenschutzverwaltung im geschützten Adminbereich.')
) as starter(event_key, title, subject, body)
where not exists (select 1 from public.runa_email_templates t where t.event_key = starter.event_key);
