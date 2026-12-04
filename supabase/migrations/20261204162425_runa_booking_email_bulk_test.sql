create function public.runa_record_booking_email_tests(
  p_booking uuid,p_source_available boolean,p_checks jsonb,p_checked timestamptz
) returns void
language plpgsql security invoker
set search_path=''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_booking is null or p_source_available is null or p_checked is null
     or jsonb_typeof(p_checks) is distinct from 'array' then
    raise exception 'Invalid booking email test' using errcode='22023';
  end if;
  if jsonb_array_length(p_checks)>100 or (not p_source_available and p_checks<>'[]'::jsonb) then
    raise exception 'Invalid booking email test scope' using errcode='22023';
  end if;

  -- Serialize concurrent group checks of the same booking.
  perform pg_advisory_xact_lock(hashtextextended('runa_email_test_booking:'||p_booking::text,0));

  with current_checks as materialized (
    select * from jsonb_to_recordset(p_checks) as c(rule_id uuid,result_code text,due_at timestamptz)
  ), recorded as (
    insert into public.runa_email_test_queue as q
      (context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at)
    select 'booking',p_booking,null,c.rule_id,c.result_code,c.due_at,p_checked
    from current_checks c order by c.rule_id
    on conflict (context_kind,context_id,package_id,rule_id) do update
    set result_code=excluded.result_code,due_at=excluded.due_at,checked_at=excluded.checked_at
    where q.checked_at <= excluded.checked_at
  )
  update public.runa_email_test_queue q
  set result_code=case when p_source_available then 'rule_unavailable' else 'source_unavailable' end,
      due_at=null,checked_at=p_checked
  where q.context_kind='booking' and q.context_id=p_booking and q.checked_at<=p_checked
    and not exists(select 1 from current_checks c where c.rule_id=q.rule_id);
end;
$$;
revoke all on function public.runa_record_booking_email_tests(uuid,boolean,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.runa_record_booking_email_tests(uuid,boolean,jsonb,timestamptz)
  to authenticated;
