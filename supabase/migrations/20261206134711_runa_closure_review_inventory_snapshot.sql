alter table public.runa_privacy_closure_reviews
  add column inventory_snapshot jsonb check (inventory_snapshot is null or jsonb_typeof(inventory_snapshot) = 'object'),
  add column identity_review_event_id bigint references public.runa_privacy_case_events(id);

create or replace function runa_privacy_internal.record_closure_review(p_case uuid, p_decision text, p_rationale text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target public.runa_privacy_cases%rowtype;
  previous public.runa_privacy_closure_reviews%rowtype;
  result bigint;
  inventory_at_review jsonb;
  identity_event_at_review bigint;
  rationale_clean text := pg_catalog.btrim(p_rationale);
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  if p_decision is null or p_decision not in ('hold', 'ready') or
     rationale_clean is null or pg_catalog.char_length(rationale_clean) not between 1 and 1000 then
    raise exception using errcode = '22023', message = 'Invalid closure review';
  end if;

  select * into target from public.runa_privacy_cases where id = p_case for update;
  if not found or target.request_kind <> 'account_closure' or target.status = 'closed' then
    raise exception using errcode = '22023', message = 'Open account closure required';
  end if;

  if p_decision = 'ready' and (target.identity_method is null or target.requester_user_id is null) then
    raise exception using errcode = '22023', message = 'Verified identity and linked account required';
  end if;

  if p_decision = 'ready' then
    inventory_at_review := runa_privacy_internal.account_closure_inventory(p_case);
    select id into identity_event_at_review from public.runa_privacy_case_events
    where case_id = p_case and event_type = 'identity_reviewed' order by id desc limit 1;
    if identity_event_at_review is null then
      raise exception using errcode = '22023', message = 'Identity review event required';
    end if;
  end if;

  select * into previous from public.runa_privacy_closure_reviews
  where case_id = p_case order by id desc limit 1;
  if found and previous.decision = p_decision and previous.rationale = rationale_clean
     and previous.actor_id = auth.uid()
     and previous.inventory_snapshot is not distinct from inventory_at_review
     and previous.identity_review_event_id is not distinct from identity_event_at_review then
    return previous.id;
  end if;

  insert into public.runa_privacy_closure_reviews
    (case_id, actor_id, decision, rationale, inventory_snapshot, identity_review_event_id)
  values (p_case, auth.uid(), p_decision, rationale_clean, inventory_at_review, identity_event_at_review) returning id into result;
  return result;
end;
$function$;
