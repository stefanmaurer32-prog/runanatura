create function runa_privacy_internal.approved_report_for_print(p_case uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  output jsonb;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select pg_catalog.jsonb_build_object(
    'reference', c.reference::text, 'revision', a.report_revision,
    'body', a.approved_body, 'approved_at', a.approved_at
  ) into output
  from public.runa_privacy_cases c
  join public.runa_privacy_report_drafts d on d.case_id = c.id
  join lateral (
    select id from public.runa_privacy_case_events
    where case_id = c.id and event_type = 'identity_reviewed'
    order by id desc limit 1
  ) verified on true
  join lateral (
    select report_revision, identity_review_event_id, recipient_email, approved_body, approved_at
    from public.runa_privacy_report_approvals
    where case_id = c.id order by id desc limit 1
  ) a on a.report_revision = d.revision
    and a.identity_review_event_id = verified.id and a.recipient_email = c.contact_email
  where c.id = p_case and c.identity_method is not null;

  return output;
end;
$function$;

revoke all on function runa_privacy_internal.approved_report_for_print(uuid) from public, anon, authenticated;
grant execute on function runa_privacy_internal.approved_report_for_print(uuid) to authenticated;

create function public.runa_approved_privacy_report_for_print(p_case uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.approved_report_for_print(p_case);
$function$;

revoke all on function public.runa_approved_privacy_report_for_print(uuid) from public, anon, authenticated;
grant execute on function public.runa_approved_privacy_report_for_print(uuid) to authenticated;
