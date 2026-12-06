-- Delivery metadata contains no copy of the message or recipient address.
alter table public.runa_privacy_intake_notifications
  add column delivery_state text not null default 'queued'
    check (delivery_state in ('queued', 'sending', 'accepted', 'rejected', 'uncertain', 'blocked')),
  add column attempt_count integer not null default 0 check (attempt_count between 0 and 5),
  add column attempt_id uuid,
  add column last_attempt_at timestamptz,
  add column next_attempt_at timestamptz,
  add column finished_at timestamptz,
  add column provider_http_status integer check (provider_http_status between 100 and 599),
  add constraint runa_privacy_intake_delivery_attempt
    check ((delivery_state = 'sending') = (attempt_id is not null));

create index runa_privacy_intake_delivery_queue
  on public.runa_privacy_intake_notifications(queued_at, case_id, event_key)
  where delivery_state = 'queued';

-- Private implementations use an empty search path. The public wrappers only grant the worker access.
create function runa_privacy_internal.intake_delivery_templates()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'templates', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('eventKey', t.event_key, 'draft', t.released))
      from public.runa_email_templates t
      where t.event_key in ('privacy_intake_customer', 'privacy_intake_admin')
        and t.segment = 'eigene' and t.purpose = 'transactional' and t.trashed_at is null
    ), '[]'::jsonb),
    'placeholders', coalesce((
      select pg_catalog.jsonb_agg(to_jsonb(p))
      from public.runa_email_placeholders p
      where not p.archived and (cardinality(p.segments) = 0 or 'eigene' = any(p.segments))
    ), '[]'::jsonb)
  );
$$;

create function runa_privacy_internal.claim_intake_delivery(p_since timestamptz, p_events text[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  claimed jsonb;
begin
  if p_since is null or not pg_catalog.isfinite(p_since) or p_events is null
    or pg_catalog.cardinality(p_events) not between 1 and 2
    or not p_events <@ array['privacy_intake_customer', 'privacy_intake_admin']::text[] then
    raise exception using errcode = '22023', message = 'Invalid intake dispatch parameters';
  end if;

  -- An interrupted send may already have reached the provider. Never send it again automatically.
  update public.runa_privacy_intake_notifications
  set delivery_state = 'uncertain', attempt_id = null, finished_at = clock_timestamp()
  where delivery_state = 'sending' and last_attempt_at < clock_timestamp() - interval '10 minutes';

  with candidate as (
    select n.case_id, n.event_key, c.reference,
      case when n.event_key = 'privacy_intake_customer' then c.contact_email end as recipient
    from public.runa_privacy_intake_notifications n
    join public.runa_privacy_cases c on c.id = n.case_id
    where n.delivery_state = 'queued' and n.queued_at >= p_since
      and n.event_key = any(p_events) and c.status <> 'closed'
      and (n.next_attempt_at is null or n.next_attempt_at <= clock_timestamp())
    order by n.queued_at, n.case_id, n.event_key
    limit 1
    for update of n skip locked
  )
  update public.runa_privacy_intake_notifications n
  set delivery_state = 'sending', attempt_id = gen_random_uuid(), attempt_count = n.attempt_count + 1,
    last_attempt_at = clock_timestamp(), next_attempt_at = null
  from candidate c
  where n.case_id = c.case_id and n.event_key = c.event_key
  returning pg_catalog.jsonb_build_object(
    'attemptId', n.attempt_id, 'caseId', n.case_id, 'eventKey', n.event_key,
    'reference', c.reference::text, 'recipient', c.recipient
  ) into claimed;
  return claimed;
end;
$$;

create function runa_privacy_internal.finish_intake_delivery(
  p_case uuid, p_event text, p_attempt uuid, p_result text, p_http integer, p_retry_seconds integer
)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_result is null or p_result not in ('accepted', 'rejected', 'uncertain', 'blocked', 'throttled')
    or (p_result = 'throttled' and (p_retry_seconds is null or p_retry_seconds not between 60 and 86400))
    or (p_result <> 'throttled' and p_retry_seconds is not null) then
    raise exception using errcode = '22023', message = 'Invalid intake dispatch result';
  end if;

  update public.runa_privacy_intake_notifications
  set delivery_state = case when p_result = 'throttled' then
      case when attempt_count < 5 then 'queued' else 'rejected' end
    else p_result end,
    next_attempt_at = case when p_result = 'throttled' and attempt_count < 5
      then clock_timestamp() + pg_catalog.make_interval(secs => p_retry_seconds) end,
    finished_at = case when p_result <> 'throttled' or attempt_count = 5 then clock_timestamp() end,
    provider_http_status = p_http, attempt_id = null
  where case_id = p_case and event_key = p_event and delivery_state = 'sending' and attempt_id = p_attempt;
  return found;
end;
$$;

create function public.runa_privacy_intake_delivery_templates()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select runa_privacy_internal.intake_delivery_templates(); $$;

create function public.runa_claim_privacy_intake_delivery(p_since timestamptz, p_events text[])
returns jsonb language sql security invoker set search_path = ''
as $$ select runa_privacy_internal.claim_intake_delivery(p_since, p_events); $$;

create function public.runa_finish_privacy_intake_delivery(
  p_case uuid, p_event text, p_attempt uuid, p_result text, p_http integer, p_retry_seconds integer
)
returns boolean language sql security invoker set search_path = ''
as $$ select runa_privacy_internal.finish_intake_delivery(p_case, p_event, p_attempt, p_result, p_http, p_retry_seconds); $$;

revoke all on function
  runa_privacy_internal.intake_delivery_templates(),
  runa_privacy_internal.claim_intake_delivery(timestamptz,text[]),
  runa_privacy_internal.finish_intake_delivery(uuid,text,uuid,text,integer,integer),
  public.runa_privacy_intake_delivery_templates(),
  public.runa_claim_privacy_intake_delivery(timestamptz,text[]),
  public.runa_finish_privacy_intake_delivery(uuid,text,uuid,text,integer,integer)
from public, anon, authenticated, service_role;
grant usage on schema runa_privacy_internal to service_role;
grant execute on function
  runa_privacy_internal.intake_delivery_templates(),
  runa_privacy_internal.claim_intake_delivery(timestamptz,text[]),
  runa_privacy_internal.finish_intake_delivery(uuid,text,uuid,text,integer,integer),
  public.runa_privacy_intake_delivery_templates(),
  public.runa_claim_privacy_intake_delivery(timestamptz,text[]),
  public.runa_finish_privacy_intake_delivery(uuid,text,uuid,text,integer,integer)
to service_role;
