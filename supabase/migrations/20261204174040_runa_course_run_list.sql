create function runa_booking_access.course_run_list(p_filter text,p_sort text,p_offset integer,p_limit integer)
returns jsonb
language plpgsql stable security definer
set search_path=''
as $$
declare
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
  result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_filter is null or p_filter not in ('all','red','green','yellow','other')
     or p_sort is null or p_sort not in ('priority','colour','date_asc','date_desc','deadline','few_seats','many_seats') then
    raise exception 'Invalid course review filter or order' using errcode='22023';
  end if;

  with upcoming as (
    select c.session_id,c.offer_id,c.title,c.starts_at,c.ends_at,c.minimum,c.capacity,c.confirmed,c.decision,c.needs_review,
      coalesce(c.decision in ('proceed','cancel_review') and not c.needs_review,false) as decided,
      ((c.starts_at at time zone 'Europe/Zurich')::date-o.run_warning_days::integer) as warning_on,
      ((c.starts_at at time zone 'Europe/Zurich')::date-o.run_decision_days::integer) as decision_on,
      greatest(c.capacity-c.confirmed-other_seats.places,0) as free_places
    from runa_booking_access.course_run_decision_context c
    join public.offers o on o.id=c.offer_id
    cross join lateral (
      select coalesce(sum(b.participants),0) as places
      from public.bookings b
      where b.session_id=c.session_id and b.offer_id=c.offer_id and not b.is_test_booking
        and (b.status in ('completed','no_show')
          or (b.status='pending' and b.reservation_expires_at>statement_timestamp()))
    ) other_seats
    where c.eligible
  ), phases as (
    select u.*,
      case
        when u.capacity<u.minimum then 'capacity_conflict'
        when u.confirmed>=u.minimum then 'minimum_met'
        when today>=u.decision_on then 'decision_due'
        when today>=u.warning_on then 'warning'
        else 'monitoring'
      end as phase
    from upcoming u
  ), classified as materialized (
    select p.session_id,p.offer_id,p.title,p.starts_at,p.ends_at,p.minimum,p.capacity,p.confirmed,p.free_places,
      p.warning_on,p.decision_on,p.decision,p.needs_review,p.phase,
      case
        when p.phase='capacity_conflict' or p.needs_review or (p.phase='decision_due' and not p.decided) then 'red'
        when p.free_places=0 then 'green'
        when p.phase in ('warning','monitoring') and not p.decided then 'yellow'
        else 'other'
      end as tone
    from phases p
  ), counts as (
    select count(*) as "all",
      count(*) filter (where c.tone='red') as red,
      count(*) filter (where c.tone='green') as green,
      count(*) filter (where c.tone='yellow') as yellow,
      count(*) filter (where c.tone='other') as other
    from classified c
  ), ranked as (
    select c.*,row_number() over (order by
      case when p_sort='priority' then case c.tone when 'red' then 0 when 'yellow' then 1 else 2 end end,
      case when p_sort='colour' then case c.tone when 'red' then 0 when 'green' then 1 when 'yellow' then 2 else 3 end end,
      case when p_sort in ('priority','deadline') then c.decision_on end,
      case when p_sort='date_desc' then c.starts_at end desc,
      case when p_sort='few_seats' then c.free_places end,
      case when p_sort='many_seats' then c.free_places end desc,
      c.starts_at,c.session_id
    ) as position
    from classified c where p_filter='all' or c.tone=p_filter
  )
  select jsonb_build_object(
    'counts',to_jsonb(counts),
    'items',coalesce((
      select jsonb_agg(to_jsonb(page)-'position' order by page.position)
      from (
        select * from ranked r order by r.position
        offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,24),1),100)
      ) page
    ),'[]'::jsonb)
  ) into result from counts;
  return result;
end;
$$;
revoke all on function runa_booking_access.course_run_list(text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.course_run_list(text,text,integer,integer) to authenticated;

create function public.runa_course_run_list(p_filter text default 'all',p_sort text default 'priority',p_offset integer default 0,p_limit integer default 24)
returns jsonb language sql stable security invoker
set search_path=''
as $$ select runa_booking_access.course_run_list(p_filter,p_sort,p_offset,p_limit); $$;
revoke all on function public.runa_course_run_list(text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_course_run_list(text,text,integer,integer) to authenticated;
