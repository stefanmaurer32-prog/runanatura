create table public.runa_email_transport_probe_runs (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.runa_email_templates(id) on delete cascade,
  template_revision integer not null check (template_revision>0),
  version text not null check (version in ('draft','released')),
  scenario text not null check (scenario in ('accepted','throttled','rejected','timeout')),
  result_code text not null check (result_code in ('accepted','throttled','rejected','uncertain')),
  http_status smallint check (http_status between 100 and 599),
  retry_after integer check (retry_after>=0),
  recorded_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (
    (result_code='accepted' and http_status is not distinct from 201) or
    (result_code='throttled' and http_status is not distinct from 429) or
    (result_code='rejected' and http_status is not null and http_status between 400 and 499 and http_status not in (408,409,429)) or
    result_code='uncertain'
  ),
  check (retry_after is null or result_code='throttled')
);
create index runa_email_transport_probe_runs_template_recent
  on public.runa_email_transport_probe_runs(template_id,created_at desc,id);
create index runa_email_transport_probe_runs_actor
  on public.runa_email_transport_probe_runs(recorded_by) where recorded_by is not null;

alter table public.runa_email_transport_probe_runs enable row level security;
revoke all on public.runa_email_transport_probe_runs from public,anon,authenticated,service_role;
grant select on public.runa_email_transport_probe_runs to authenticated;
grant insert(template_id,template_revision,version,scenario,result_code,http_status,retry_after)
  on public.runa_email_transport_probe_runs to authenticated;

create policy runa_email_transport_probe_runs_read on public.runa_email_transport_probe_runs
  for select to authenticated using ((select public.is_admin()));
create policy runa_email_transport_probe_runs_insert on public.runa_email_transport_probe_runs
  for insert to authenticated with check (
    (select public.is_admin()) and recorded_by=(select auth.uid()) and exists (
      select 1 from public.runa_email_templates t where t.id=template_id and t.revision=template_revision
        and t.purpose='transactional' and t.trashed_at is null
        and (version='draft' or t.released is not null)
    )
  );
