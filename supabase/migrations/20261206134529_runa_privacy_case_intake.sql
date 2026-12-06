create schema runa_privacy_internal;
revoke all on schema runa_privacy_internal from public, anon, authenticated;

create table public.runa_privacy_cases (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  request_kind text not null check (request_kind in (
    'access', 'rectification', 'erasure', 'restriction', 'withdrawal',
    'portability', 'account_closure', 'marketing_opt_out'
  )),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 120),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 120),
  contact_email text not null check (char_length(contact_email) between 3 and 254 and
    contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+$'),
  intake_channel text not null check (intake_channel in ('email', 'phone', 'letter', 'in_person')),
  received_on date not null check (isfinite(received_on)),
  due_on date not null check (isfinite(due_on) and due_on >= received_on),
  status text not null default 'received' check (status in ('received', 'in_review', 'closed')),
  created_at timestamptz not null default now()
);

create table public.runa_privacy_case_events (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.runa_privacy_cases(id),
  actor_id uuid not null,
  event_type text not null check (event_type in ('intake', 'case_updated')),
  status text not null,
  due_on date not null,
  recorded_at timestamptz not null default now()
);

create index runa_privacy_cases_status_due on public.runa_privacy_cases(status, due_on);
create index runa_privacy_case_events_case on public.runa_privacy_case_events(case_id, id);

alter table public.runa_privacy_cases enable row level security;
alter table public.runa_privacy_case_events enable row level security;
revoke all on public.runa_privacy_cases, public.runa_privacy_case_events from public, anon, authenticated;
grant select on public.runa_privacy_cases, public.runa_privacy_case_events to authenticated;
grant insert (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on),
  update (status, due_on) on public.runa_privacy_cases to authenticated;

create policy runa_privacy_case_access on public.runa_privacy_cases
  for all to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2')
  with check ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create policy runa_privacy_case_event_read on public.runa_privacy_case_events
  for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create function runa_privacy_internal.log_case_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and old.status = new.status and old.due_on = new.due_on then
    return new;
  end if;

  insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
  values (new.id, auth.uid(), case when tg_op = 'INSERT' then 'intake' else 'case_updated' end,
    new.status, new.due_on);
  return new;
end;
$function$;

revoke all on function runa_privacy_internal.log_case_event() from public, anon, authenticated;
create trigger runa_privacy_case_log
  after insert or update of status, due_on on public.runa_privacy_cases
  for each row execute function runa_privacy_internal.log_case_event();
