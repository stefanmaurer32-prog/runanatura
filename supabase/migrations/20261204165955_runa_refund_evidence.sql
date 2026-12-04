create table runa_booking_access.refund_evidence (
  booking_id uuid not null references public.bookings(id) on delete cascade,
  revision integer not null check (revision>0),
  check_version text not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  received numeric(14,2) not null check (received>0),
  previous_refunds numeric(14,2) not null check (previous_refunds>=0 and previous_refunds<=received),
  note text not null check (char_length(note)<=500),
  recorded_at timestamptz not null default clock_timestamp(),
  recorded_by uuid references auth.users(id) on delete set null,
  primary key (booking_id,revision)
);
alter table runa_booking_access.refund_evidence enable row level security;
revoke all on runa_booking_access.refund_evidence from public,anon,authenticated,service_role;

create view runa_booking_access.refund_evidence_context with (security_invoker=true) as
select b.id as booking_id,b.booking_number::text,o.title,s.id as session_id,b.currency,b.total_price,
  b.payment_status,b.payment_method,
  b.payment_status in ('paid','partially_refunded') and s.status in ('scheduled','cancelled')
    and b.currency ~ '^[A-Z]{3}$' as eligible,
  md5(jsonb_build_array(s.id,s.status,extract(epoch from s.starts_at),b.total_price,b.currency,b.payment_method,
    b.payment_status,b.payment_reference)::text) as check_version
from public.bookings b
join public.offer_sessions s on s.id=b.session_id and s.offer_id=b.offer_id
join public.offers o on o.id=b.offer_id
where not b.is_test_booking;
revoke all on runa_booking_access.refund_evidence_context from public,anon,authenticated,service_role;

create function runa_booking_access.read_refund_evidence(p_booking uuid)
returns jsonb
language plpgsql stable security definer
set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select to_jsonb(c)||jsonb_build_object(
    'revision',coalesce(e.revision,0),
    'review',case when e.revision is null then null else jsonb_build_object(
      'received',e.received,'previous_refunds',e.previous_refunds,'currency',e.currency,'note',e.note,'recorded_at',e.recorded_at,
      'stale',e.check_version<>c.check_version,
      'remaining',case when e.check_version=c.check_version and e.received=c.total_price
        and (c.payment_status='partially_refunded')=(e.previous_refunds>0) then e.received-e.previous_refunds end
    ) end
  ) into result
  from runa_booking_access.refund_evidence_context c
  left join lateral (select r.* from runa_booking_access.refund_evidence r
    where r.booking_id=c.booking_id order by r.revision desc limit 1) e on true
  where c.booking_id=p_booking;
  return result;
end;
$$;

create function runa_booking_access.record_refund_evidence(
  p_booking uuid,p_revision integer,p_check_version text,p_received numeric,p_previous_refunds numeric,p_note text,p_attested boolean
) returns text
language plpgsql security definer
set search_path=''
as $$
declare
  current_booking runa_booking_access.refund_evidence_context%rowtype;
  latest_revision integer;
  reason text := btrim(coalesce(p_note,''), E' \n\r\t');
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_booking is null or p_revision is null or p_revision<0 or p_revision>=2147483647
     or p_check_version is null or p_check_version !~ '^[a-f0-9]{32}$'
     or p_attested is distinct from true or char_length(reason)>500
     or p_received is null or p_received<=0 or p_received>999999999999.99 or p_received<>round(p_received,2)
     or p_previous_refunds is null or p_previous_refunds<0 or p_previous_refunds>p_received
     or p_previous_refunds<>round(p_previous_refunds,2) then return 'invalid'; end if;

  perform 1 from public.bookings b where b.id=p_booking for update;
  select c.* into current_booking from runa_booking_access.refund_evidence_context c where c.booking_id=p_booking;
  if not found or not current_booking.eligible then return 'ineligible'; end if;
  select coalesce(max(r.revision),0) into latest_revision
  from runa_booking_access.refund_evidence r where r.booking_id=p_booking;
  if p_revision<>latest_revision or p_check_version<>current_booking.check_version then return 'changed'; end if;
  insert into runa_booking_access.refund_evidence(booking_id,revision,check_version,currency,received,previous_refunds,note,recorded_by)
  values(p_booking,p_revision+1,p_check_version,current_booking.currency,p_received,p_previous_refunds,reason,auth.uid());
  return 'saved';
end;
$$;
revoke all on function runa_booking_access.read_refund_evidence(uuid),
  runa_booking_access.record_refund_evidence(uuid,integer,text,numeric,numeric,text,boolean) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.read_refund_evidence(uuid),
  runa_booking_access.record_refund_evidence(uuid,integer,text,numeric,numeric,text,boolean) to authenticated;

create function public.runa_read_refund_evidence(p_booking uuid)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_booking_access.read_refund_evidence(p_booking); $$;
create function public.runa_record_refund_evidence(
  p_booking uuid,p_revision integer,p_check_version text,p_received numeric,p_previous_refunds numeric,p_note text,p_attested boolean
) returns text language sql security invoker set search_path=''
as $$ select runa_booking_access.record_refund_evidence(p_booking,p_revision,p_check_version,p_received,p_previous_refunds,p_note,p_attested); $$;
revoke all on function public.runa_read_refund_evidence(uuid),
  public.runa_record_refund_evidence(uuid,integer,text,numeric,numeric,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.runa_read_refund_evidence(uuid),
  public.runa_record_refund_evidence(uuid,integer,text,numeric,numeric,text,boolean) to authenticated;
