-- This queue only holds decisions from manual simulations. It has no mail payload.
create table public.runa_email_test_queue (
  id uuid primary key default gen_random_uuid(),
  context_kind text not null check (context_kind in ('booking','order','account','membership')),
  context_id uuid not null,
  package_id uuid,
  rule_id uuid not null,
  result_code text not null check (result_code in (
    'ready','source_unavailable','rule_unavailable','test_booking','event_unavailable','past_due',
    'recipient_missing','template_missing','draft_only','marketing','placeholder_issues'
  )),
  due_at timestamptz,
  checked_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((context_kind='membership') = (package_id is not null)),
  check (result_code<>'ready' or due_at is not null),
  unique nulls not distinct (context_kind,context_id,package_id,rule_id)
);
create index runa_email_test_queue_recent on public.runa_email_test_queue(checked_at desc,id);

alter table public.runa_email_test_queue enable row level security;
revoke all on public.runa_email_test_queue from public,anon,authenticated,service_role;
grant select,delete on public.runa_email_test_queue to authenticated;
grant insert (context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at),
  update (result_code,due_at,checked_at) on public.runa_email_test_queue to authenticated;
create policy runa_email_test_queue_admin on public.runa_email_test_queue for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.runa_record_email_test(
  p_kind text,p_context uuid,p_package uuid,p_rule uuid,p_result text,p_due timestamptz,p_checked timestamptz
) returns uuid
language plpgsql security invoker
set search_path=''
as $$
declare
  result_id uuid;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  insert into public.runa_email_test_queue as q (context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at)
  values (p_kind,p_context,p_package,p_rule,p_result,p_due,p_checked)
  on conflict (context_kind,context_id,package_id,rule_id) do update
  set result_code=excluded.result_code,due_at=excluded.due_at,checked_at=excluded.checked_at
  where q.checked_at <= excluded.checked_at
  returning id into result_id;

  if result_id is null then
    select q.id into result_id from public.runa_email_test_queue q
    where q.context_kind=p_kind and q.context_id=p_context and q.package_id is not distinct from p_package and q.rule_id=p_rule;
  end if;
  return result_id;
end;
$$;
revoke all on function public.runa_record_email_test(text,uuid,uuid,uuid,text,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.runa_record_email_test(text,uuid,uuid,uuid,text,timestamptz,timestamptz) to authenticated;
