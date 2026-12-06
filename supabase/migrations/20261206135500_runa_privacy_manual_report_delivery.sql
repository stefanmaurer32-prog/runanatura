create table public.runa_privacy_report_deliveries (
  id uuid primary key,
  approval_id bigint not null references public.runa_privacy_report_approvals(id),
  actor_id uuid not null references auth.users(id),
  delivery_method text not null check (delivery_method in ('protected_link', 'encrypted_document')),
  sent_on date not null check (pg_catalog.isfinite(sent_on)),
  recorded_at timestamptz not null default now()
);

create index runa_privacy_report_deliveries_approval
  on public.runa_privacy_report_deliveries(approval_id, recorded_at desc);
alter table public.runa_privacy_report_deliveries enable row level security;
revoke all on public.runa_privacy_report_deliveries from public, anon, authenticated, service_role;
grant select on public.runa_privacy_report_deliveries to authenticated;

create policy runa_privacy_report_deliveries_admin_read on public.runa_privacy_report_deliveries
  for select to authenticated using (
    (select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2'
    and exists (select 1 from public.runa_privacy_report_approvals a where a.id = approval_id)
  );

create function runa_privacy_internal.record_report_delivery(
  p_case uuid, p_approval bigint, p_delivery uuid, p_method text, p_sent_on date
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  approval public.runa_privacy_report_approvals%rowtype;
  existing public.runa_privacy_report_deliveries%rowtype;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  if p_delivery is null or p_approval is null or p_method is null
    or p_method not in ('protected_link', 'encrypted_document')
    or p_sent_on is null or not pg_catalog.isfinite(p_sent_on)
    or p_sent_on > (now() at time zone 'Europe/Zurich')::date then
    raise exception using errcode = '22023', message = 'Valid delivery details required';
  end if;

  perform 1 from public.runa_privacy_cases where id = p_case and status in ('received', 'in_review') for update;
  if not found or runa_privacy_internal.approved_report_for_print(p_case) is null then
    raise exception using errcode = '22023', message = 'Current approved report required';
  end if;

  select * into approval from public.runa_privacy_report_approvals where case_id = p_case order by id desc limit 1;
  if approval.id is distinct from p_approval or p_sent_on < (approval.approved_at at time zone 'Europe/Zurich')::date then
    raise exception using errcode = '22023', message = 'Dispatch must refer to the current approved report';
  end if;

  insert into public.runa_privacy_report_deliveries (id, approval_id, actor_id, delivery_method, sent_on)
  values (p_delivery, p_approval, auth.uid(), p_method, p_sent_on)
  on conflict (id) do nothing;
  if not found then
    select * into strict existing from public.runa_privacy_report_deliveries where id = p_delivery;
    if existing.approval_id <> p_approval or existing.actor_id <> auth.uid()
      or existing.delivery_method <> p_method or existing.sent_on <> p_sent_on then
      raise exception using errcode = '22023', message = 'Delivery identifier already recorded';
    end if;
  end if;
end;
$function$;

revoke all on function runa_privacy_internal.record_report_delivery(uuid, bigint, uuid, text, date)
  from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.record_report_delivery(uuid, bigint, uuid, text, date) to authenticated;

create function public.runa_record_privacy_report_delivery(
  p_case uuid, p_approval bigint, p_delivery uuid, p_method text, p_sent_on date
)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.record_report_delivery(p_case, p_approval, p_delivery, p_method, p_sent_on);
$function$;

revoke all on function public.runa_record_privacy_report_delivery(uuid, bigint, uuid, text, date)
  from public, anon, authenticated, service_role;
grant execute on function public.runa_record_privacy_report_delivery(uuid, bigint, uuid, text, date) to authenticated;
