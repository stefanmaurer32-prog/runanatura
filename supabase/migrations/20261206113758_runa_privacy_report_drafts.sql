create table public.runa_privacy_report_drafts (
  case_id uuid primary key references public.runa_privacy_cases(id),
  body text not null check (char_length(btrim(body)) between 1 and 24000),
  revision integer not null check (revision > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid not null
);

alter table public.runa_privacy_report_drafts enable row level security;
revoke all on public.runa_privacy_report_drafts from public, anon, authenticated, service_role;
grant select on public.runa_privacy_report_drafts to authenticated;

create policy runa_privacy_report_draft_read on public.runa_privacy_report_drafts
  for select to authenticated using (
    (select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2'
    and exists (
      select 1 from public.runa_privacy_cases c
      where c.id = case_id and c.identity_method is not null
    )
  );

alter table public.runa_privacy_case_events
  drop constraint runa_privacy_case_events_event_type_check,
  add constraint runa_privacy_case_events_event_type_check
    check (event_type in ('intake', 'case_updated', 'identity_reviewed', 'report_draft_saved'));

create function runa_privacy_internal.save_report_draft(p_case uuid, p_body text, p_revision integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target public.runa_privacy_cases%rowtype;
  expected_revision integer;
  new_revision integer;
  clean_body text := pg_catalog.btrim(p_body);
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;
  if clean_body is null or pg_catalog.char_length(clean_body) not between 1 and 24000
    or p_revision is null or p_revision < 0 then
    raise exception using errcode = '22023', message = 'Invalid report draft';
  end if;

  select * into target from public.runa_privacy_cases where id = p_case for update;
  if not found or target.status = 'closed' or target.identity_method is null then
    raise exception using errcode = '22023', message = 'Verified open request required';
  end if;

  select revision into expected_revision from public.runa_privacy_report_drafts where case_id = p_case;
  if coalesce(expected_revision, 0) <> p_revision then
    raise exception using errcode = '40001', message = 'Report changed; reload before saving';
  end if;

  insert into public.runa_privacy_report_drafts (case_id, body, revision, updated_by)
  values (p_case, clean_body, p_revision + 1, auth.uid())
  on conflict (case_id) do update
    set body = excluded.body, revision = excluded.revision, updated_by = excluded.updated_by, updated_at = now()
  returning revision into new_revision;

  insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
  values (p_case, auth.uid(), 'report_draft_saved', target.status, target.due_on);
  return new_revision;
end;
$function$;

revoke all on function runa_privacy_internal.save_report_draft(uuid, text, integer) from public, anon, authenticated;
grant execute on function runa_privacy_internal.save_report_draft(uuid, text, integer) to authenticated;

create function public.runa_save_privacy_report_draft(p_case uuid, p_body text, p_revision integer)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.save_report_draft(p_case, p_body, p_revision);
$function$;

revoke all on function public.runa_save_privacy_report_draft(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.runa_save_privacy_report_draft(uuid, text, integer) to authenticated;
