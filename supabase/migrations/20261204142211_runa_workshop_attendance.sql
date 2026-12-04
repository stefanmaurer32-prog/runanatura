create table public.runa_workshop_attendance (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  session_id uuid not null references public.offer_sessions(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at>starts_at),
  present boolean not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  revision integer not null default 1 check (revision>0)
);
create index runa_workshop_attendance_session on public.runa_workshop_attendance(session_id);
create index runa_workshop_attendance_actor on public.runa_workshop_attendance(recorded_by) where recorded_by is not null;
alter table public.runa_workshop_attendance enable row level security;
revoke all on public.runa_workshop_attendance from public,anon,authenticated,service_role;

create view runa_booking_access.eligible_workshop_bookings with (security_invoker=true) as
  select b.id as booking_id,b.user_id,s.id as session_id,s.starts_at,s.ends_at,o.title
  from public.bookings b
  join public.offer_sessions s on s.id=b.session_id and s.offer_id=b.offer_id
  join public.offers o on o.id=b.offer_id
  join public.offer_categories category on category.id=o.category_id
  where category.slug='naturworkshops'
    and not b.is_test_booking and b.status in ('confirmed','completed')
    and s.status in ('scheduled','completed') and s.ends_at<=now();

create view runa_booking_access.confirmed_workshop_visits with (security_invoker=true) as
  select e.*
  from runa_booking_access.eligible_workshop_bookings e
  join public.runa_workshop_attendance a on a.booking_id=e.booking_id and a.present
    and a.session_id=e.session_id and a.starts_at=e.starts_at and a.ends_at=e.ends_at;
revoke all on runa_booking_access.eligible_workshop_bookings,runa_booking_access.confirmed_workshop_visits
  from public,anon,authenticated,service_role;

create function runa_booking_access.can_manage_workshop_attendance()
returns boolean
language sql stable security invoker
set search_path = ''
as $function$
  select public.is_admin() is true and exists(
    select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
  );
$function$;
revoke all on function runa_booking_access.can_manage_workshop_attendance() from public,anon,authenticated,service_role;

create function runa_booking_access.workshop_attendance_for_admin(p_booking_ids uuid[])
returns table(booking_id uuid,eligible boolean,confirmed boolean,present boolean,revision integer)
language plpgsql stable security definer
set search_path = ''
as $function$
begin
  if not runa_booking_access.can_manage_workshop_attendance() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  return query
  select b.id,e.booking_id is not null,c.booking_id is not null,coalesce(a.present,false),coalesce(a.revision,0)
  from public.bookings b
  left join runa_booking_access.eligible_workshop_bookings e on e.booking_id=b.id
  left join public.runa_workshop_attendance a on a.booking_id=b.id
  left join runa_booking_access.confirmed_workshop_visits c on c.booking_id=b.id
  where b.id=any(p_booking_ids) and (e.booking_id is not null or a.booking_id is not null);
end;
$function$;

create function runa_booking_access.set_workshop_attendance(p_booking_id uuid,p_revision integer,p_present boolean)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  eligible runa_booking_access.eligible_workshop_bookings%rowtype;
begin
  if not runa_booking_access.can_manage_workshop_attendance() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_revision is null or p_revision<0 or p_present is null then return 'invalid'; end if;

  perform 1 from public.bookings where id=p_booking_id for update;
  if not found then return 'unavailable'; end if;

  if p_present then
    select * into eligible from runa_booking_access.eligible_workshop_bookings where booking_id=p_booking_id;
    if not found then return 'ineligible'; end if;
    if p_revision=0 then
      insert into public.runa_workshop_attendance(booking_id,session_id,starts_at,ends_at,present,recorded_by)
      values(p_booking_id,eligible.session_id,eligible.starts_at,eligible.ends_at,true,auth.uid())
      on conflict(booking_id) do nothing;
      return case when found then 'confirmed' else 'changed' end;
    end if;

    update public.runa_workshop_attendance
    set session_id=eligible.session_id,starts_at=eligible.starts_at,ends_at=eligible.ends_at,
        present=true,recorded_by=auth.uid(),recorded_at=now(),revision=revision+1
    where booking_id=p_booking_id and revision=p_revision;
    return case when found then 'confirmed' else 'changed' end;
  end if;

  update public.runa_workshop_attendance
  set present=false,recorded_by=auth.uid(),recorded_at=now(),revision=revision+1
  where booking_id=p_booking_id and revision=p_revision and present;
  return case when found then 'removed' else 'changed' end;
end;
$function$;

revoke all on function runa_booking_access.workshop_attendance_for_admin(uuid[]),
  runa_booking_access.set_workshop_attendance(uuid,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.workshop_attendance_for_admin(uuid[]),
  runa_booking_access.set_workshop_attendance(uuid,integer,boolean) to authenticated;

create function public.runa_workshop_attendance_for_admin(p_booking_ids uuid[])
returns table(booking_id uuid,eligible boolean,confirmed boolean,present boolean,revision integer)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_booking_access.workshop_attendance_for_admin(p_booking_ids);
$function$;
create function public.runa_set_workshop_attendance(p_booking_id uuid,p_revision integer,p_present boolean)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_booking_access.set_workshop_attendance(p_booking_id,p_revision,p_present);
$function$;
revoke all on function public.runa_workshop_attendance_for_admin(uuid[]),public.runa_set_workshop_attendance(uuid,integer,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.runa_workshop_attendance_for_admin(uuid[]),public.runa_set_workshop_attendance(uuid,integer,boolean)
  to authenticated;

alter table public.runa_growth_award_rules
  drop constraint runa_growth_award_rules_metric_check,
  add constraint runa_growth_award_rules_metric_check check (
    metric in ('compass','goal','course','meditation','workshop','confirmed_workshop','task','milestone','active_days','streak')
  );

create or replace function runa_member_access.growth_overview(p_period text,p_anchor date)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
  today date := (now() at time zone 'Europe/Zurich')::date;
  since date;
  until_date date;
  report jsonb;
  awards jsonb;
begin
  if member is null or public.runa_community_access() is distinct from true then
    raise exception 'Membership required' using errcode='42501';
  end if;
  if p_period is null or p_period not in ('week','month','year') then
    raise exception 'Invalid period' using errcode='22023';
  end if;
  if p_anchor is not null and (not isfinite(p_anchor) or p_anchor<date '1900-01-01' or p_anchor>today) then
    raise exception 'Invalid review date' using errcode='22023';
  end if;
  since := date_trunc(p_period,coalesce(p_anchor,today)::timestamp)::date;
  until_date := least(today,(since+case p_period when 'week' then interval '1 week'
    when 'month' then interval '1 month' else interval '1 year' end)::date-1);
  with course_done as (
    select p.slug,p.title,max(m.completed_at) as finished
    from public.runa_course_publications p
    cross join lateral jsonb_array_elements(p.curriculum) chapter
    cross join lateral jsonb_array_elements(case when jsonb_typeof(chapter->'lessons')='array' then chapter->'lessons' else '[]'::jsonb end) lesson
    left join public.runa_course_lesson_progress m on m.slug=p.slug and m.user_id=member
      and m.lesson_id::text=lesson->>'id' and public.runa_course_lesson_hash(p.curriculum,m.lesson_id)=m.content_hash
    where p.visible and not p.is_workbook
    group by p.slug,p.title
    having count(*)=count(m.lesson_id)
  ), events as (
    select 'compass' as kind,(created_at at time zone 'Europe/Zurich')::date as day, 'Kompass-Auswertung gespeichert' as title
      from public.runa_compass_results where user_id=member
    union all select 'goal',min(c.recorded_on),g.title
      from public.runa_development_check_ins c join public.runa_development_goals g on g.id=c.goal_id and g.user_id=c.user_id
      where c.user_id=member and c.progress=100 group by g.id,g.title
    union all select 'checkin',c.recorded_on,g.title
      from public.runa_development_check_ins c join public.runa_development_goals g on g.id=c.goal_id and g.user_id=c.user_id
      where c.user_id=member and c.progress<100
    union all select 'course',(finished at time zone 'Europe/Zurich')::date,title from course_done
    union all select 'meditation',(completion.completed_at at time zone 'Europe/Zurich')::date,entry.title
      from public.runa_growth_audio_completions completion join public.runa_audio_entries entry on entry.id=completion.entry_id
      where completion.user_id=member
    union all select 'confirmed_workshop',visit.day,visit.title
      from (select distinct session_id,(ends_at at time zone 'Europe/Zurich')::date as day,title
        from runa_booking_access.confirmed_workshop_visits where user_id=member) visit
    union all select kind,recorded_on,title from public.runa_growth_journal where user_id=member
  ), days as (
    select distinct day from events where day<=today
  ), numbered as (
    select day,day-(row_number() over(order by day))::integer as run from days
  ), consecutive as (
    select count(*) as total from numbered group by run having max(day)>=today-1
  ), counts as (
    select kind,count(*) as total from events group by kind
    union all select 'active_days',count(*) from days
    union all select 'streak',coalesce(max(total),0) from consecutive
  ), recent as (
    select kind,day,title from events where day between since and until_date
  ), series as (
    select date_trunc(case p_period when 'year' then 'month' else 'day' end,day::timestamp)::date as day,count(*) as total
    from recent group by 1
  )
  select jsonb_build_object(
    'from',since,'to',until_date,
    'totals',(select jsonb_object_agg(kind,total) from counts),
    'period',(select coalesce(jsonb_object_agg(kind,total),'{}'::jsonb) from (select kind,count(*) as total from recent group by kind) c),
    'series',(select coalesce(jsonb_agg(to_jsonb(series) order by day),'[]'::jsonb) from series),
    'timeline',(select coalesce(jsonb_agg(to_jsonb(items) order by day desc,title),'[]'::jsonb)
      from (select * from recent order by day desc,title limit 40) items)
  ) into report;

  insert into public.runa_growth_awards(user_id,rule_id,title,message,symbol,metric,achieved)
    select member,r.id,r.title,r.message,r.symbol,r.metric,(report->'totals'->>r.metric)::integer
    from public.runa_growth_award_rules r
    where r.active and (report->'totals'->>r.metric)::integer>=r.threshold
    on conflict(user_id,rule_id) do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',id,'title',title,'message',message,'symbol',symbol,'metric',metric,'achieved',achieved,
    'day',(awarded_at at time zone 'Europe/Zurich')::date
  ) order by awarded_at desc,id),'[]'::jsonb) into awards from public.runa_growth_awards where user_id=member;
  return report||jsonb_build_object('awards',awards);
end;
$function$;
create or replace function runa_booking_access.get_owned_bookings(p_offset integer)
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
      b.is_test_booking,
      attendance.booking_id is not null as workshop_attended
    from public.bookings b
    join public.offer_sessions s on s.id = b.session_id
    join public.offers o on o.id = b.offer_id
    left join runa_booking_access.confirmed_workshop_visits attendance on attendance.booking_id=b.id
    where b.user_id = (select auth.uid())
      and exists (
        select 1 from public.user_roles r
        where r.user_id = b.user_id and r.role in ('member', 'admin', 'superadmin')
      )
    order by s.starts_at desc, b.booking_number desc
    limit 21 offset greatest(coalesce(p_offset, 0), 0)
  ) booking;
$function$;

create or replace function runa_member_access.business_activity(p_months integer)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  snapshot_at timestamptz := now();
  month_local timestamp := date_trunc('month', snapshot_at at time zone 'Europe/Zurich');
  first_month timestamp;
  first_instant timestamptz;
begin
  if auth.uid() is null or public.is_admin() is distinct from true or not exists (
    select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_months is null or p_months not in (3,6,12) then
    raise exception 'Unsupported activity period' using errcode = '22023';
  end if;
  first_month := month_local - make_interval(months => p_months - 1);
  first_instant := first_month at time zone 'Europe/Zurich';

  return (
    with months as (
      select month from generate_series(first_month,month_local,interval '1 month') as calendar(month)
    ),
    learning as (
      select p.slug,p.version,p.curriculum,p.is_workbook from public.runa_course_publications p where p.visible
    ),
    progress as (
      select mark.user_id from public.runa_course_progress mark
      join learning p on p.slug=mark.slug and p.curriculum is null and p.version=mark.version
      union
      select mark.user_id from public.runa_course_lesson_progress mark
      join learning p on p.slug=mark.slug and p.curriculum is not null
      where public.runa_course_lesson_hash(p.curriculum,mark.lesson_id)=mark.content_hash
    ),
    audio as (
      select
        count(*) filter (where release_at is null or release_at <= snapshot_at) as published,
        count(*) filter (where release_at > snapshot_at) as scheduled
      from public.runa_audio_entries where lifecycle='active' and visible
    ),
    workshops as (
      select date_trunc('month',ends_at at time zone 'Europe/Zurich') as month,count(*) as total
      from runa_booking_access.confirmed_workshop_visits
      where ends_at>=first_instant and ends_at<=snapshot_at group by 1
    ),
    community_posts as (
      select date_trunc('month',created_at at time zone 'Europe/Zurich') as month,count(*) as total
      from public.runa_community_posts
      where not hidden and created_at >= first_instant and created_at <= snapshot_at group by 1
    ),
    community_replies as (
      select date_trunc('month',reply.created_at at time zone 'Europe/Zurich') as month,count(*) as total
      from public.runa_community_replies reply
      join public.runa_community_posts post on post.id=reply.post_id
      where not post.hidden and not reply.hidden and reply.created_at >= first_instant
        and reply.created_at <= snapshot_at group by 1
    )
    select jsonb_build_object(
      'snapshot_at',snapshot_at,
      'published_courses',(select count(*) from learning where curriculum is not null and not is_workbook),
      'published_workbooks',(select count(*) from learning where is_workbook),
      'published_learning_materials',(select count(*) from learning where curriculum is null),
      'members_with_progress',(select count(distinct progress.user_id) from progress
        join public.user_roles r on r.user_id=progress.user_id and r.role='member'
        join auth.users u on u.id=progress.user_id and u.email_confirmed_at is not null and not u.is_anonymous),
      'published_audio',audio.published,
      'scheduled_audio',audio.scheduled,
      'months',(select jsonb_agg(jsonb_build_object(
        'month',to_char(months.month,'YYYY-MM-DD'),
        'community_posts',coalesce(community_posts.total,0),
        'community_replies',coalesce(community_replies.total,0),
        'confirmed_workshop_bookings',coalesce(workshops.total,0)
      ) order by months.month) from months
        left join community_posts on community_posts.month=months.month
        left join community_replies on community_replies.month=months.month
        left join workshops on workshops.month=months.month)
    )
    from audio
  );
end;
$function$;
notify pgrst,'reload schema';
