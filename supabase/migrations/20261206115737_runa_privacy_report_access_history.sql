alter table runa_privacy_internal.report_download_access add column revoked_by uuid;

create function runa_privacy_internal.list_report_access(p_case uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  current_approval bigint;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  if runa_privacy_internal.approved_report_for_print(p_case) is not null then
    select max(id) into current_approval from public.runa_privacy_report_approvals where case_id = p_case;
  end if;

  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'issued_at', entries.expires_at - interval '24 hours',
      'expires_at', entries.expires_at, 'used_at', entries.used_at, 'revoked_at', entries.revoked_at,
      'status', case
        when entries.used_at is not null then 'used'
        when entries.revoked_at is not null then 'revoked'
        when entries.expires_at <= current_timestamp then 'expired'
        when entries.failed_attempts >= 5 then 'locked'
        when entries.approval_id is distinct from current_approval then 'invalid'
        else 'open'
      end
    ) order by entries.expires_at desc)
    from (
      select expires_at, used_at, revoked_at, failed_attempts, approval_id
      from runa_privacy_internal.report_download_access where case_id = p_case
      order by expires_at desc limit 20
    ) entries
  ), '[]'::jsonb);
end;
$function$;

create function runa_privacy_internal.revoke_report_access(p_case uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  perform 1 from public.runa_privacy_cases where id = p_case for update;
  if not found then return false; end if;

  update runa_privacy_internal.report_download_access
  set revoked_at = current_timestamp, revoked_by = auth.uid()
  where case_id = p_case and used_at is null and revoked_at is null and expires_at > current_timestamp;
  return found;
end;
$function$;

revoke all on function runa_privacy_internal.list_report_access(uuid),
  runa_privacy_internal.revoke_report_access(uuid) from public, anon, authenticated;
grant execute on function runa_privacy_internal.list_report_access(uuid),
  runa_privacy_internal.revoke_report_access(uuid) to authenticated;

create function public.runa_list_privacy_report_access(p_case uuid)
returns jsonb language sql stable security invoker set search_path = '' as $function$
  select runa_privacy_internal.list_report_access(p_case);
$function$;

create function public.runa_revoke_privacy_report_access(p_case uuid)
returns boolean language sql security invoker set search_path = '' as $function$
  select runa_privacy_internal.revoke_report_access(p_case);
$function$;

revoke all on function public.runa_list_privacy_report_access(uuid),
  public.runa_revoke_privacy_report_access(uuid) from public, anon, authenticated;
grant execute on function public.runa_list_privacy_report_access(uuid),
  public.runa_revoke_privacy_report_access(uuid) to authenticated;
