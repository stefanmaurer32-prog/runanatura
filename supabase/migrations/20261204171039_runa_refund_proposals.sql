create table runa_booking_access.refund_proposals (
  booking_id uuid not null,
  revision integer not null check (revision>0),
  evidence_revision integer not null,
  state text not null check (state in ('prepared','confirmed','withdrawn')),
  amount numeric(14,2) not null check (amount>0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  payment_method text not null check (btrim(payment_method)<>''),
  processing_route text not null check (processing_route in ('provider_review','manual')),
  note text not null check (char_length(note)<=500),
  recorded_at timestamptz not null default clock_timestamp(),
  recorded_by uuid references auth.users(id) on delete set null,
  primary key (booking_id,revision),
  foreign key (booking_id,evidence_revision)
    references runa_booking_access.refund_evidence(booking_id,revision) on delete cascade
);
alter table runa_booking_access.refund_proposals enable row level security;
revoke all on runa_booking_access.refund_proposals from public,anon,authenticated,service_role;

create function runa_booking_access.refund_proposal_context(p_booking uuid)
returns jsonb
language sql stable security invoker
set search_path=''
as $$
  select jsonb_build_object(
    'booking_id',b.id,'booking_number',r.data->'booking_number','session_id',s.id,'title',r.data->'title',
    'cancelled',s.status='cancelled','currency',r.data->'currency','payment_method',b.payment_method,
    'original_amount',r.data->'total_price','previous_refunds',r.data#>'{review,previous_refunds}',
    'evidence_revision',r.data->'revision',
    'available_amount',case when (r.data->>'eligible')::boolean and nullif(btrim(b.payment_method),'') is not null
      then (r.data#>>'{review,remaining}')::numeric end,
    'processing_route',case when b.payment_method in ('stripe','twint') and nullif(btrim(b.payment_reference),'') is not null
      then 'provider_review' else 'manual' end
  )
  from public.bookings b
  join public.offer_sessions s on s.id=b.session_id and s.offer_id=b.offer_id
  cross join lateral (select runa_booking_access.read_refund_evidence(b.id) as data) r
  where b.id=p_booking and r.data is not null;
$$;
revoke all on function runa_booking_access.refund_proposal_context(uuid) from public,anon,authenticated,service_role;

create function runa_booking_access.read_refund_proposal(p_booking uuid,p_offset integer)
returns jsonb
language plpgsql stable security definer
set search_path=''
as $$
declare
  context jsonb;
  latest runa_booking_access.refund_proposals%rowtype;
  history jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  context := runa_booking_access.refund_proposal_context(p_booking);
  if context is null then return null; end if;
  select r.* into latest from runa_booking_access.refund_proposals r
    where r.booking_id=p_booking order by r.revision desc limit 1;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.revision desc),'[]'::jsonb) into history
  from (select p.revision,p.evidence_revision,p.state,p.amount,p.currency,p.payment_method,p.processing_route,p.note,p.recorded_at
    from runa_booking_access.refund_proposals p where p.booking_id=p_booking
    order by p.revision desc offset greatest(coalesce(p_offset,0),0) limit 21) r;
  return context || jsonb_build_object(
    'revision',coalesce(latest.revision,0),'state',latest.state,'history',history,
    'stale',coalesce(latest.state<>'withdrawn' and
      (latest.evidence_revision is distinct from (context->>'evidence_revision')::integer
       or latest.amount is distinct from (context->>'available_amount')::numeric),false)
  );
end;
$$;

create function runa_booking_access.record_refund_proposal(
  p_booking uuid,p_revision integer,p_evidence_revision integer,p_action text,p_note text
) returns text
language plpgsql security definer
set search_path=''
as $$
declare
  context jsonb;
  latest runa_booking_access.refund_proposals%rowtype;
  amount numeric;
  reason text := btrim(coalesce(p_note,''), E' \n\r\t');
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_booking is null or p_revision is null or p_revision<0 or p_revision>=2147483647
     or p_evidence_revision is null or p_evidence_revision<0
     or p_action is null or p_action not in ('prepared','confirmed','withdrawn')
     or char_length(reason)>500 then return 'invalid'; end if;

  -- The evidence writer takes the same lock before adding another revision.
  perform 1 from public.bookings b where b.id=p_booking for update;
  context := runa_booking_access.refund_proposal_context(p_booking);
  if context is null then return 'ineligible'; end if;
  select r.* into latest from runa_booking_access.refund_proposals r
    where r.booking_id=p_booking order by r.revision desc limit 1;
  if coalesce(latest.revision,0)<>p_revision
     or (context->>'evidence_revision')::integer<>p_evidence_revision then return 'changed'; end if;

  if p_action='withdrawn' then
    if latest.state is null or latest.state='withdrawn' then return 'ineligible'; end if;
    insert into runa_booking_access.refund_proposals
      (booking_id,revision,evidence_revision,state,amount,currency,payment_method,processing_route,note,recorded_by)
    values (p_booking,p_revision+1,latest.evidence_revision,p_action,latest.amount,latest.currency,
      latest.payment_method,latest.processing_route,reason,auth.uid());
    return 'saved';
  end if;

  amount := (context->>'available_amount')::numeric;
  if amount is null or amount<=0 then return 'ineligible'; end if;
  if p_action='confirmed' then
    if (context->>'cancelled')::boolean is distinct from true then return 'course_not_cancelled'; end if;
    if latest.state is distinct from 'prepared' or latest.evidence_revision is distinct from p_evidence_revision
       or latest.amount is distinct from amount then return 'changed'; end if;
  elsif latest.state in ('prepared','confirmed')
     and latest.evidence_revision=p_evidence_revision and latest.amount=amount then
    return 'already_open';
  end if;

  insert into runa_booking_access.refund_proposals
    (booking_id,revision,evidence_revision,state,amount,currency,payment_method,processing_route,note,recorded_by)
  values (p_booking,p_revision+1,p_evidence_revision,p_action,amount,context->>'currency',context->>'payment_method',
    context->>'processing_route',reason,auth.uid());
  return 'saved';
end;
$$;

revoke all on function runa_booking_access.read_refund_proposal(uuid,integer),
  runa_booking_access.record_refund_proposal(uuid,integer,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.read_refund_proposal(uuid,integer),
  runa_booking_access.record_refund_proposal(uuid,integer,integer,text,text) to authenticated;

create function public.runa_read_refund_proposal(p_booking uuid,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_booking_access.read_refund_proposal(p_booking,p_offset); $$;
create function public.runa_record_refund_proposal(
  p_booking uuid,p_revision integer,p_evidence_revision integer,p_action text,p_note text
) returns text language sql security invoker set search_path=''
as $$ select runa_booking_access.record_refund_proposal(p_booking,p_revision,p_evidence_revision,p_action,p_note); $$;
revoke all on function public.runa_read_refund_proposal(uuid,integer),
  public.runa_record_refund_proposal(uuid,integer,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.runa_read_refund_proposal(uuid,integer),
  public.runa_record_refund_proposal(uuid,integer,integer,text,text) to authenticated;
