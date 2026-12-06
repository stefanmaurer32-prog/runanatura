create table public.runa_privacy_closure_reviews (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.runa_privacy_cases(id),
  actor_id uuid not null,
  decision text not null check (decision in ('hold', 'ready')),
  rationale text not null check (char_length(btrim(rationale)) between 1 and 1000),
  recorded_at timestamptz not null default now()
);

create index runa_privacy_closure_reviews_case on public.runa_privacy_closure_reviews(case_id, id);
alter table public.runa_privacy_closure_reviews enable row level security;
revoke all on public.runa_privacy_closure_reviews from public, anon, authenticated;
grant select on public.runa_privacy_closure_reviews to authenticated;

create policy runa_privacy_closure_review_read on public.runa_privacy_closure_reviews
  for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create function runa_privacy_internal.record_closure_review(p_case uuid, p_decision text, p_rationale text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target public.runa_privacy_cases%rowtype;
  previous public.runa_privacy_closure_reviews%rowtype;
  result bigint;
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

  select * into previous from public.runa_privacy_closure_reviews
  where case_id = p_case order by id desc limit 1;
  if found and previous.decision = p_decision and previous.rationale = rationale_clean
     and previous.actor_id = auth.uid() then
    return previous.id;
  end if;

  insert into public.runa_privacy_closure_reviews (case_id, actor_id, decision, rationale)
  values (p_case, auth.uid(), p_decision, rationale_clean) returning id into result;
  return result;
end;
$function$;

revoke all on function runa_privacy_internal.record_closure_review(uuid, text, text) from public, anon, authenticated;
grant execute on function runa_privacy_internal.record_closure_review(uuid, text, text) to authenticated;

create function public.runa_record_closure_review(p_case uuid, p_decision text, p_rationale text)
returns bigint
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.record_closure_review(p_case, p_decision, p_rationale);
$function$;

revoke all on function public.runa_record_closure_review(uuid, text, text) from public, anon, authenticated;
grant execute on function public.runa_record_closure_review(uuid, text, text) to authenticated;
