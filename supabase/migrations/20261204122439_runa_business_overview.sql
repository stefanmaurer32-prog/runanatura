-- Aggregate existing operational data behind the same administrator check used by Runa.
-- The browser receives amounts and counts only. No source tables get new grants.
create function runa_member_access.business_overview(p_months integer)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  snapshot_at timestamptz := now();
  month_local timestamp := date_trunc('month', snapshot_at at time zone 'Europe/Zurich');
  first_month timestamp;
  first_instant timestamptz;
  current_month_start timestamptz := month_local at time zone 'Europe/Zurich';
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_months is null or p_months not in (3,6,12) then
    raise exception 'Unsupported overview period' using errcode = '22023';
  end if;

  first_month := month_local - make_interval(months => p_months - 1);
  first_instant := first_month at time zone 'Europe/Zurich';

  return (
    with months as (
      select month from generate_series(first_month, month_local, interval '1 month') as calendar(month)
    ),
    digital_requests as (
      select date_trunc('month', requested_at at time zone 'Europe/Zurich') as month, count(*) as total
      from public.runa_digital_orders where requested_at >= first_instant and requested_at <= snapshot_at group by 1
    ),
    digital_confirmations as (
      select date_trunc('month', resolved_at at time zone 'Europe/Zurich') as month,
        count(*) as total, sum(price_rappen) as value_rappen
      from public.runa_digital_orders
      where state = 'completed' and resolved_at >= first_instant and resolved_at <= snapshot_at group by 1
    ),
    received_bookings as (
      select date_trunc('month', created_at at time zone 'Europe/Zurich') as month, count(*) as total
      from public.bookings
      where not is_test_booking and created_at >= first_instant and created_at <= snapshot_at group by 1
    ),
    monthly_runs as (
      select date_trunc('month', created_at at time zone 'Europe/Zurich') as month, count(*) as total
      from public.runa_ai_hub_runs
      where workspace = 'runa-natura' and created_at >= first_instant and created_at <= snapshot_at group by 1
    ),
    upcoming as (
      select id from public.offer_sessions
      where status = 'scheduled' and starts_at >= snapshot_at and starts_at < snapshot_at + interval '30 days'
    ),
    members as (
      select r.user_id from public.user_roles r
      join auth.users u on u.id = r.user_id
      where r.role = 'member' and u.email_confirmed_at is not null and u.is_anonymous is false
    )
    select jsonb_build_object(
      'snapshot_at', snapshot_at,
      'open_orders', (select count(*) from public.runa_digital_orders
        where state = 'requested' and requested_at <= snapshot_at),
      'upcoming_sessions', (select count(*) from upcoming),
      'upcoming_bookings', (select count(*) from public.bookings booking
        join upcoming on upcoming.id = booking.session_id where booking.status = 'confirmed' and not booking.is_test_booking),
      'member_accounts', (select count(distinct user_id) from members),
      'package_members', (select count(distinct assignment.user_id) from public.runa_membership_assignments assignment
        join members on members.user_id = assignment.user_id
        where assignment.starts_at <= snapshot_at and assignment.revoked_at is null
        and (assignment.expires_at is null or assignment.expires_at > snapshot_at)),
      'failed_model_calls', (select count(*) from public.runa_ai_hub_runs where workspace = 'runa-natura'
        and not success and created_at >= current_month_start and created_at <= snapshot_at),
      'months', (
        select jsonb_agg(jsonb_build_object(
          'month', to_char(months.month, 'YYYY-MM-DD'),
          'order_requests', coalesce(digital_requests.total,0),
          'confirmed_orders', coalesce(digital_confirmations.total,0),
          'confirmed_rappen', coalesce(digital_confirmations.value_rappen,0),
          'received_bookings', coalesce(received_bookings.total,0),
          'model_calls', coalesce(monthly_runs.total,0)
        ) order by months.month)
        from months
        left join digital_requests on digital_requests.month = months.month
        left join digital_confirmations on digital_confirmations.month = months.month
        left join received_bookings on received_bookings.month = months.month
        left join monthly_runs on monthly_runs.month = months.month
      )
    )
  );
end;
$function$;
revoke all on function runa_member_access.business_overview(integer) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.business_overview(integer) to authenticated;

create function public.runa_business_overview(p_months integer default 6)
returns jsonb
language sql stable security invoker
set search_path = ''
as $function$
  select runa_member_access.business_overview(p_months);
$function$;
revoke all on function public.runa_business_overview(integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_business_overview(integer) to authenticated;
notify pgrst, 'reload schema';
