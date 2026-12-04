create function public.runa_course_cancellation_review(p_session uuid,p_offset integer default 0,p_limit integer default 24)
returns jsonb
language plpgsql stable security invoker
set search_path=''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;

  with selected as (
    select s.id,s.offer_id,s.starts_at,s.ends_at,s.status,s.cancelled_at,o.title,o.min_participants
    from public.offer_sessions s join public.offers o on o.id=s.offer_id where s.id=p_session
  ), relevant as materialized (
    select b.id,b.booking_number,b.participants,b.status,b.total_price,b.currency,b.payment_status,b.payment_method,
      b.status in ('confirmed','pending','reserved','waitlisted') as contact_candidate
    from selected s join public.bookings b on b.session_id=s.id and b.offer_id=s.offer_id
    where not b.is_test_booking
  ), totals as (
    select count(*) as bookings,
      count(*) filter (where b.contact_candidate) as contact_candidates,
      coalesce(sum(b.participants) filter (where b.status='confirmed'),0) as confirmed_participants,
      count(*) filter (where b.payment_status='pending' or b.payment_status='unpaid' and b.total_price>0) as open_payments,
      count(*) filter (where b.payment_status in ('paid','partially_refunded')) as review_refunds,
      count(*) filter (where b.payment_status='refunded') as recorded_refunds
    from relevant b
  ), visible as (
    select b.* from relevant b order by b.booking_number,b.id
    offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,24),1),100)
  )
  select jsonb_build_object(
    'session',to_jsonb(s),
    'totals',to_jsonb(t),
    'bookings',coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('booking_number',b.booking_number::text)
      order by b.booking_number,b.id) from visible b),'[]'::jsonb)
  ) into result from selected s cross join totals t;
  return result;
end;
$$;
revoke all on function public.runa_course_cancellation_review(uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_course_cancellation_review(uuid,integer,integer) to authenticated;
