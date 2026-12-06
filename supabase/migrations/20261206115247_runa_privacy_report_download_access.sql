create table runa_privacy_internal.report_download_access (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  case_id uuid not null references public.runa_privacy_cases(id),
  approval_id bigint not null references public.runa_privacy_report_approvals(id),
  issued_by uuid not null,
  expires_at timestamptz not null,
  failed_attempts smallint not null default 0 check (failed_attempts between 0 and 5),
  used_at timestamptz,
  revoked_at timestamptz
);

create index runa_report_download_access_case on runa_privacy_internal.report_download_access(case_id);
alter table runa_privacy_internal.report_download_access enable row level security;
revoke all on runa_privacy_internal.report_download_access from public, anon, authenticated, service_role;

create function runa_privacy_internal.issue_report_access(p_case uuid, p_token_hash text, p_code_hash text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $function$
declare
  approval bigint;
  expiry timestamptz := current_timestamp + interval '24 hours';
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  perform 1 from public.runa_privacy_cases where id = p_case for update;
  if not found or runa_privacy_internal.approved_report_for_print(p_case) is null then
    raise exception using errcode = '22023', message = 'Valid current approval required';
  end if;
  select id into strict approval from public.runa_privacy_report_approvals
  where case_id = p_case order by id desc limit 1;

  update runa_privacy_internal.report_download_access set revoked_at = current_timestamp
  where case_id = p_case and used_at is null and revoked_at is null and expires_at > current_timestamp;
  insert into runa_privacy_internal.report_download_access
    (token_hash, code_hash, case_id, approval_id, issued_by, expires_at)
  values (p_token_hash, p_code_hash, p_case, approval, auth.uid(), expiry);
  return expiry;
end;
$function$;

revoke all on function runa_privacy_internal.issue_report_access(uuid, text, text) from public, anon, authenticated;
grant execute on function runa_privacy_internal.issue_report_access(uuid, text, text) to authenticated;

create function public.runa_issue_privacy_report_access(p_case uuid, p_token_hash text, p_code_hash text)
returns timestamptz
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.issue_report_access(p_case, p_token_hash, p_code_hash);
$function$;

revoke all on function public.runa_issue_privacy_report_access(uuid, text, text) from public, anon, authenticated;
grant execute on function public.runa_issue_privacy_report_access(uuid, text, text) to authenticated;

create function public.runa_redeem_privacy_report_access(p_token_hash text, p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_case uuid;
  access_row runa_privacy_internal.report_download_access%rowtype;
  result jsonb;
begin
  select case_id into target_case from runa_privacy_internal.report_download_access where token_hash = p_token_hash;
  if not found then return null; end if;
  perform 1 from public.runa_privacy_cases where id = target_case for update;

  select * into access_row from runa_privacy_internal.report_download_access
  where token_hash = p_token_hash for update;
  if not found or access_row.expires_at <= current_timestamp or access_row.used_at is not null
    or access_row.revoked_at is not null or access_row.failed_attempts >= 5 then return null; end if;

  if access_row.code_hash is distinct from p_code_hash then
    update runa_privacy_internal.report_download_access set failed_attempts = failed_attempts + 1
    where token_hash = p_token_hash;
    return null;
  end if;

  select pg_catalog.jsonb_build_object(
    'reference', c.reference::text, 'revision', a.report_revision, 'body', a.approved_body
  ) into result
  from public.runa_privacy_cases c
  join public.runa_privacy_report_drafts d on d.case_id = c.id
  join public.runa_privacy_report_approvals a on a.case_id = c.id and a.id = access_row.approval_id
  where c.id = target_case and c.identity_method is not null
    and a.recipient_email = c.contact_email and a.report_revision = d.revision
    and a.id = (select max(id) from public.runa_privacy_report_approvals where case_id = c.id)
    and a.identity_review_event_id = (
      select max(id) from public.runa_privacy_case_events where case_id = c.id and event_type = 'identity_reviewed'
    );
  if result is null then return null; end if;

  update runa_privacy_internal.report_download_access set used_at = current_timestamp where token_hash = p_token_hash;
  return result;
end;
$function$;

revoke all on function public.runa_redeem_privacy_report_access(text, text) from public, anon, authenticated;
grant execute on function public.runa_redeem_privacy_report_access(text, text) to service_role;
