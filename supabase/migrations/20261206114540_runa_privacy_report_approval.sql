create table public.runa_privacy_report_approvals (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.runa_privacy_cases(id),
  report_revision integer not null check (report_revision > 0),
  identity_review_event_id bigint not null references public.runa_privacy_case_events(id),
  approved_by uuid not null,
  recipient_email text not null,
  approved_body text not null,
  approved_at timestamptz not null default now(),
  unique (case_id, report_revision, identity_review_event_id, recipient_email)
);

alter table public.runa_privacy_report_approvals enable row level security;
revoke all on public.runa_privacy_report_approvals from public, anon, authenticated, service_role;
grant select (id, case_id, report_revision, identity_review_event_id, recipient_email, approved_at)
  on public.runa_privacy_report_approvals to authenticated;

create policy runa_privacy_report_approval_read on public.runa_privacy_report_approvals
  for select to authenticated using (
    (select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2'
    and exists (
      select 1 from public.runa_privacy_cases c
      where c.id = case_id and c.identity_method is not null
    )
  );

alter table public.runa_privacy_case_events
  drop constraint runa_privacy_case_events_event_type_check,
  add constraint runa_privacy_case_events_event_type_check check (
    event_type in ('intake', 'case_updated', 'identity_reviewed', 'report_draft_saved', 'report_approved')
  );

create function runa_privacy_internal.approve_report(p_case uuid, p_revision integer, p_identity_event bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target public.runa_privacy_cases%rowtype;
  report public.runa_privacy_report_drafts%rowtype;
  identity_event bigint;
  approval_id bigint;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select * into target from public.runa_privacy_cases where id = p_case for update;
  if not found or target.status = 'closed' or target.identity_method is null then
    raise exception using errcode = '22023', message = 'Verified open request required';
  end if;

  select id into identity_event from public.runa_privacy_case_events
  where case_id = p_case and event_type = 'identity_reviewed' order by id desc limit 1;
  select * into report from public.runa_privacy_report_drafts where case_id = p_case;
  if not found or report.revision is distinct from p_revision
    or identity_event is null or identity_event is distinct from p_identity_event then
    raise exception using errcode = '40001', message = 'Draft or identity changed; review again';
  end if;
  if report.body ~ $pattern$(^|\n)[[:blank:]]*\[[^\n]*\][[:blank:]]*($|\n)$pattern$ then
    raise exception using errcode = '22023', message = 'Unresolved outline hints';
  end if;

  insert into public.runa_privacy_report_approvals
    (case_id, report_revision, identity_review_event_id, approved_by, recipient_email, approved_body)
  values (p_case, p_revision, identity_event, auth.uid(), target.contact_email, report.body)
  on conflict (case_id, report_revision, identity_review_event_id, recipient_email) do nothing
  returning id into approval_id;

  if approval_id is null then
    select id into approval_id from public.runa_privacy_report_approvals
    where case_id = p_case and report_revision = p_revision and identity_review_event_id = identity_event
      and recipient_email = target.contact_email;
  else
    insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
    values (p_case, auth.uid(), 'report_approved', target.status, target.due_on);
  end if;
  return approval_id;
end;
$function$;

revoke all on function runa_privacy_internal.approve_report(uuid, integer, bigint) from public, anon, authenticated;
grant execute on function runa_privacy_internal.approve_report(uuid, integer, bigint) to authenticated;

create function public.runa_approve_privacy_report(p_case uuid, p_revision integer, p_identity_event bigint)
returns bigint
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.approve_report(p_case, p_revision, p_identity_event);
$function$;

revoke all on function public.runa_approve_privacy_report(uuid, integer, bigint) from public, anon, authenticated;
grant execute on function public.runa_approve_privacy_report(uuid, integer, bigint) to authenticated;
