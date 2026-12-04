create table runa_booking_access.course_run_decisions (
  session_id uuid not null references public.offer_sessions(id) on delete cascade,
  revision integer not null check (revision>0),
  decision text not null check (decision in ('proceed','cancel_review','withdraw')),
  note text not null check (char_length(note)<=1000),
  configuration jsonb not null,
  starts_at timestamptz not null,
  confirmed bigint not null check (confirmed>=0),
  minimum integer not null check (minimum>0),
  recorded_at timestamptz not null default clock_timestamp(),
  recorded_by uuid references auth.users(id) on delete set null,
  primary key (session_id,revision)
);
alter table runa_booking_access.course_run_decisions enable row level security;
revoke all on runa_booking_access.course_run_decisions from public,anon,authenticated,service_role;

create view runa_booking_access.course_run_decision_context with (security_invoker=true) as
select s.id as session_id,s.offer_id,o.title,s.starts_at,s.ends_at,o.min_participants as minimum,
  s.max_participants as capacity,bookings.confirmed,
  s.status='scheduled' and s.starts_at>statement_timestamp() and o.run_decision_days is not null as eligible,
  configuration.snapshot as configuration,
  md5(configuration.snapshot::text||':'||bookings.confirmed::text) as check_version,
  coalesce(d.revision,0) as revision,
  d.decision,
  coalesce(d.decision<>'withdraw' and (
    d.configuration is distinct from configuration.snapshot
    or (d.decision='proceed' and bookings.confirmed<least(o.min_participants,d.confirmed))
    or (d.decision='cancel_review' and bookings.confirmed<>d.confirmed)
  ),false) as needs_review
from public.offer_sessions s
join public.offers o on o.id=s.offer_id
cross join lateral (
  select coalesce(sum(b.participants),0) as confirmed
  from public.bookings b
  where b.session_id=s.id and b.offer_id=s.offer_id and b.status='confirmed' and not b.is_test_booking
) bookings
cross join lateral (
  select jsonb_build_array(s.offer_id,extract(epoch from s.starts_at),extract(epoch from s.ends_at),s.timezone,
    coalesce(nullif(s.location,''),o.location),o.min_participants,s.max_participants,o.run_warning_days,o.run_decision_days) as snapshot
) configuration
left join lateral (
  select record.* from runa_booking_access.course_run_decisions record
  where record.session_id=s.id order by record.revision desc limit 1
) d on true;
revoke all on runa_booking_access.course_run_decision_context from public,anon,authenticated,service_role;

create function runa_booking_access.read_course_run_decisions(p_sessions uuid[],p_history_offset integer)
returns jsonb
language plpgsql stable security definer
set search_path=''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_sessions is null or cardinality(p_sessions)>100
     or (p_history_offset is not null and (cardinality(p_sessions)<>1 or p_history_offset<0)) then
    raise exception 'Invalid decision scope' using errcode='22023';
  end if;
  select coalesce(jsonb_agg((to_jsonb(c)-'configuration') ||
    case when p_history_offset is null then '{}'::jsonb else jsonb_build_object('history',(
      select coalesce(jsonb_agg(to_jsonb(h) order by h.revision desc),'[]'::jsonb)
      from (
        select d.revision,d.decision,d.note,d.starts_at,d.minimum,d.confirmed,d.recorded_at
        from runa_booking_access.course_run_decisions d
        where d.session_id=c.session_id order by d.revision desc offset p_history_offset limit 21
      ) h
    )) end order by c.session_id),'[]'::jsonb) into result
  from runa_booking_access.course_run_decision_context c where c.session_id=any(p_sessions);
  return result;
end;
$$;

create function runa_booking_access.record_course_run_decision(
  p_session uuid,p_revision integer,p_check_version text,p_decision text,p_note text
) returns text
language plpgsql security definer
set search_path=''
as $$
declare
  current_run runa_booking_access.course_run_decision_context%rowtype;
  reason text := btrim(coalesce(p_note,''), E' \n\r\t');
  current_offer uuid;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_session is null or p_revision is null or p_revision<0 or p_revision>=2147483647
     or p_check_version is null or p_check_version !~ '^[a-f0-9]{32}$'
     or p_decision is null or p_decision not in ('proceed','cancel_review','withdraw')
     or char_length(reason)>1000 then return 'invalid'; end if;

  -- The session lock serializes decisions for the same appointment.
  select s.offer_id into current_offer from public.offer_sessions s where s.id=p_session for update;
  if not found then return 'unavailable'; end if;
  perform 1 from public.offers o where o.id=current_offer for share;
  select c.* into current_run from runa_booking_access.course_run_decision_context c where c.session_id=p_session;
  if not found or not current_run.eligible then return 'ineligible'; end if;
  if p_revision<>current_run.revision or p_check_version<>current_run.check_version then return 'changed'; end if;

  if p_decision='withdraw' and (current_run.decision is null or current_run.decision='withdraw') then return 'ineligible'; end if;
  if reason='' and (p_decision='cancel_review' or (p_decision='proceed' and current_run.confirmed<current_run.minimum)) then
    return 'reason_required';
  end if;
  insert into runa_booking_access.course_run_decisions
    (session_id,revision,decision,note,configuration,starts_at,confirmed,minimum,recorded_by)
  values
    (p_session,p_revision+1,p_decision,reason,current_run.configuration,current_run.starts_at,
      current_run.confirmed,current_run.minimum,auth.uid());
  return 'saved';
end;
$$;

revoke all on function runa_booking_access.read_course_run_decisions(uuid[],integer),
  runa_booking_access.record_course_run_decision(uuid,integer,text,text,text) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.read_course_run_decisions(uuid[],integer),
  runa_booking_access.record_course_run_decision(uuid,integer,text,text,text) to authenticated;

create function public.runa_course_run_decisions(p_sessions uuid[],p_history_offset integer default null)
returns jsonb
language sql stable security invoker
set search_path=''
as $$
  select runa_booking_access.read_course_run_decisions(p_sessions,p_history_offset);
$$;
create function public.runa_record_course_run_decision(
  p_session uuid,p_revision integer,p_check_version text,p_decision text,p_note text
) returns text
language sql security invoker
set search_path=''
as $$
  select runa_booking_access.record_course_run_decision(p_session,p_revision,p_check_version,p_decision,p_note);
$$;
revoke all on function public.runa_course_run_decisions(uuid[],integer),
  public.runa_record_course_run_decision(uuid,integer,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.runa_course_run_decisions(uuid[],integer),
  public.runa_record_course_run_decision(uuid,integer,text,text,text) to authenticated;
