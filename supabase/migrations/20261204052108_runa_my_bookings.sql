-- Keep the privileged projection separate from the public Data API.
create schema runa_booking_access;
revoke all on schema runa_booking_access from public, anon, authenticated;
grant usage on schema runa_booking_access to authenticated;

create function runa_booking_access.get_owned_bookings(p_offset integer)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(
    jsonb_agg(to_jsonb(booking) order by booking.starts_at desc, booking.booking_number::bigint desc),
    '[]'::jsonb
  )
  from (
    select
      b.booking_number::text as booking_number,
      o.title,
      s.starts_at,
      s.ends_at,
      s.location,
      s.status as session_status,
      b.status,
      b.participants,
      b.total_price,
      b.is_test_booking
    from public.bookings b
    join public.offer_sessions s on s.id = b.session_id
    join public.offers o on o.id = b.offer_id
    where b.user_id = (select auth.uid())
      and exists (
        select 1 from public.user_roles r
        where r.user_id = b.user_id and r.role in ('member', 'admin', 'superadmin')
      )
    order by s.starts_at desc, b.booking_number desc
    limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) booking;
$function$;

revoke all on function runa_booking_access.get_owned_bookings(integer)
from public, anon, authenticated, service_role;
grant execute on function runa_booking_access.get_owned_bookings(integer) to authenticated;

create function public.get_my_bookings(p_offset integer default 0)
returns jsonb
language sql stable security invoker
set search_path = ''
as $function$
  select runa_booking_access.get_owned_bookings(p_offset);
$function$;

revoke all on function public.get_my_bookings(integer) from public, anon, authenticated, service_role;
grant execute on function public.get_my_bookings(integer) to authenticated;

notify pgrst, 'reload schema';
