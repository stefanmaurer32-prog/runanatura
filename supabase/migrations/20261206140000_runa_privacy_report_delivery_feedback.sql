create table public.runa_privacy_report_delivery_feedback (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.runa_privacy_report_deliveries(id),
  actor_id uuid not null references auth.users(id),
  status text not null check (status in ('delivered', 'failed')),
  recorded_at timestamptz not null default now()
);

create index runa_privacy_report_delivery_feedback_delivery
  on public.runa_privacy_report_delivery_feedback(delivery_id, id desc);
alter table public.runa_privacy_report_delivery_feedback enable row level security;
revoke all on public.runa_privacy_report_delivery_feedback from public, anon, authenticated, service_role;
grant select on public.runa_privacy_report_delivery_feedback to authenticated;

create policy runa_privacy_report_delivery_feedback_admin_read
  on public.runa_privacy_report_delivery_feedback for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2'
    and exists (select 1 from public.runa_privacy_report_deliveries d where d.id = delivery_id));

create function runa_privacy_internal.record_report_delivery_feedback(p_case uuid, p_delivery uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  latest_status text;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;
  if p_status is null or p_status not in ('delivered', 'failed') then
    raise exception using errcode = '22023', message = 'Valid delivery status required';
  end if;

  perform 1
  from public.runa_privacy_report_deliveries d
  join public.runa_privacy_report_approvals a on a.id = d.approval_id
  join public.runa_privacy_cases c on c.id = a.case_id
  where d.id = p_delivery and c.id = p_case and c.identity_method is not null
  for share of c for update of d;
  if not found then
    raise exception using errcode = '22023', message = 'Recorded dispatch for this case required';
  end if;

  select f.status into latest_status
  from public.runa_privacy_report_delivery_feedback f
  where f.delivery_id = p_delivery
  order by f.id desc limit 1;

  if latest_status is distinct from p_status then
    insert into public.runa_privacy_report_delivery_feedback (delivery_id, actor_id, status)
    values (p_delivery, auth.uid(), p_status);
  end if;
end;
$function$;

revoke all on function runa_privacy_internal.record_report_delivery_feedback(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.record_report_delivery_feedback(uuid, uuid, text) to authenticated;

create function public.runa_record_privacy_report_delivery_feedback(p_case uuid, p_delivery uuid, p_status text)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.record_report_delivery_feedback(p_case, p_delivery, p_status);
$function$;

revoke all on function public.runa_record_privacy_report_delivery_feedback(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.runa_record_privacy_report_delivery_feedback(uuid, uuid, text) to authenticated;
