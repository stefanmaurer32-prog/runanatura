alter table public.offers
  add column run_warning_days smallint,
  add column run_decision_days smallint,
  add constraint offers_run_review_days check (
    (run_warning_days is null and run_decision_days is null) or
    (run_warning_days is not null and run_decision_days is not null and
      run_warning_days>=run_decision_days and run_decision_days>=0)
  );

create function public.runa_course_run_review(p_offset integer default 0,p_limit integer default 25)
returns table (
  session_id uuid,offer_id uuid,title text,starts_at timestamptz,ends_at timestamptz,
  minimum integer,capacity integer,confirmed bigint,warning_on date,decision_on date,phase text
)
language plpgsql stable security invoker
set search_path=''
as $$
declare
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;

  return query
  with upcoming as (
    select s.id as session_id,s.offer_id,o.title,s.starts_at,s.ends_at,
      o.min_participants as minimum,coalesce(s.max_participants,o.max_participants) as capacity,
      bookings.confirmed,
      ((s.starts_at at time zone 'Europe/Zurich')::date - o.run_warning_days::integer) as warning_on,
      ((s.starts_at at time zone 'Europe/Zurich')::date - o.run_decision_days::integer) as decision_on
    from public.offer_sessions s
    join public.offers o on o.id=s.offer_id and o.run_decision_days is not null
    cross join lateral (
      select coalesce(sum(b.participants),0) as confirmed
      from public.bookings b
      where b.session_id=s.id and b.offer_id=s.offer_id and b.status='confirmed' and not b.is_test_booking
    ) bookings
    where s.status='scheduled' and s.starts_at>statement_timestamp()
  ), ranked as (
    select u.*,
      case
        when u.capacity<u.minimum then 0
        when u.confirmed>=u.minimum then 4
        when today>=u.decision_on then 1
        when today>=u.warning_on then 2
        else 3
      end as priority
    from upcoming u
  )
  select r.session_id,r.offer_id,r.title,r.starts_at,r.ends_at,r.minimum,r.capacity,r.confirmed,r.warning_on,r.decision_on,
    case r.priority when 0 then 'capacity_conflict' when 1 then 'decision_due' when 2 then 'warning'
      when 3 then 'monitoring' else 'minimum_met' end
  from ranked r
  order by r.priority,r.decision_on,r.starts_at,r.session_id
  offset greatest(coalesce(p_offset,0),0)
  limit least(greatest(coalesce(p_limit,25),1),100);
end;
$$;
revoke all on function public.runa_course_run_review(integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_course_run_review(integer,integer) to authenticated;
