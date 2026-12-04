create table public.runa_waitlist_settings (
  offer_id uuid primary key references public.offers(id) on delete cascade,
  allocation_mode text not null default 'manual' check (allocation_mode in ('manual','automatic')),
  queue_order text not null default 'arrival' check (queue_order in ('arrival','first_fitting')),
  hold_hours integer not null default 24 check (hold_hours between 1 and 168),
  reminder_hours integer check (reminder_hours between 1 and hold_hours - 1),
  pass_on_expiry boolean not null default false,
  revision integer not null default 1 check (revision > 0)
);

alter table public.runa_waitlist_settings enable row level security;
revoke all on public.runa_waitlist_settings from public,anon,authenticated,service_role;
grant select on public.runa_waitlist_settings to authenticated;
grant insert (offer_id,allocation_mode,queue_order,hold_hours,reminder_hours,pass_on_expiry),
  update (allocation_mode,queue_order,hold_hours,reminder_hours,pass_on_expiry,revision)
  on public.runa_waitlist_settings to authenticated;

create policy runa_waitlist_admin_read on public.runa_waitlist_settings
  for select to authenticated using ((select public.is_admin()));
create policy runa_waitlist_admin_create on public.runa_waitlist_settings
  for insert to authenticated with check ((select public.is_admin()));
create policy runa_waitlist_admin_edit on public.runa_waitlist_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.runa_waitlist_session_preview(p_session uuid)
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  result jsonb;
  reviewed_at timestamptz := statement_timestamp();
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  with session as (
    select s.id,s.offer_id,o.title,s.status,s.starts_at,s.ends_at,s.max_participants as capacity,
      o.waitlist_enabled,coalesce(w.queue_order,'arrival') as queue_order,
      coalesce(w.allocation_mode,'manual') as allocation_mode,
      coalesce(w.hold_hours,24) as hold_hours,w.reminder_hours,coalesce(w.pass_on_expiry,false) as pass_on_expiry
    from public.offer_sessions s join public.offers o on o.id=s.offer_id
    left join public.runa_waitlist_settings w on w.offer_id=o.id
    where s.id=p_session
  ), bookings as materialized (
    select b.id,b.booking_number,b.participants,b.status,b.created_at,b.is_test_booking,b.reservation_expires_at
    from session s join public.bookings b on b.session_id=s.id
  ), capacity as (
    select s.*, greatest(s.capacity-coalesce((
      select sum(b.participants) from bookings b
      where b.status in ('confirmed','completed','no_show')
        or (b.status='pending' and b.reservation_expires_at>reviewed_at)
    ),0),0) as free_places
    from session s
  ), waiting as (
    select b.id,b.booking_number,b.participants,b.created_at from bookings b where b.status='waitlisted' and not b.is_test_booking
  ), candidate as (
    select w.* from waiting w cross join capacity c
    where c.queue_order='arrival' or w.participants<=c.free_places
    order by w.created_at,w.booking_number,w.id limit 1
  ), preview as (
    select c.*,case
      when not c.waitlist_enabled then 'disabled'
      when c.status<>'scheduled' or c.starts_at<=reviewed_at then 'inactive'
      when not exists (select 1 from waiting) then 'empty'
      when c.free_places=0 then 'full'
      when w.id is null or w.participants>c.free_places then 'group_too_large'
      else 'ready' end as result_code,
      case when w.id is null then null else jsonb_build_object(
        'booking_number',w.booking_number::text,'participants',w.participants,'created_at',w.created_at
      ) end as candidate,
      least(c.starts_at,reviewed_at+make_interval(hours=>c.hold_hours)) as simulated_expiry
    from capacity c left join candidate w on true
  )
  select to_jsonb(p) || jsonb_build_object(
    'waiting_count',(select count(*) from waiting),
    'reminder_at',case when p.result_code='ready' and
      p.simulated_expiry-make_interval(hours=>p.reminder_hours)>reviewed_at
      then p.simulated_expiry-make_interval(hours=>p.reminder_hours) end
  ) into result from preview p;
  return result;
end;
$$;

revoke all on function public.runa_waitlist_session_preview(uuid) from public,anon,authenticated,service_role;
grant execute on function public.runa_waitlist_session_preview(uuid) to authenticated;
