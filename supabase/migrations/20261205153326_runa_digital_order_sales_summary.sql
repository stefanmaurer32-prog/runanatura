create index runa_digital_orders_completed_at on public.runa_digital_orders(resolved_at)
where state='completed';

create function public.runa_admin_digital_order_sales(p_from date,p_to date)
returns table(item_kind text,order_count bigint,amount_rappen bigint)
language plpgsql stable security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true
     or public.runa_community_access() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;

  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_from < date '1900-01-01' or p_to < p_from
     or p_to > (now() at time zone 'Europe/Zurich')::date then
    raise exception 'Invalid reporting period' using errcode='22023';
  end if;

  return query
    select o.item_kind,count(*),sum(o.price_rappen)
    from public.runa_digital_orders o
    where o.state='completed'
      and o.resolved_at >= (p_from::timestamp at time zone 'Europe/Zurich')
      and o.resolved_at < ((p_to+1)::timestamp at time zone 'Europe/Zurich')
    group by o.item_kind;
end;
$function$;

revoke all on function public.runa_admin_digital_order_sales(date,date) from public, anon, authenticated, service_role;
grant execute on function public.runa_admin_digital_order_sales(date,date) to authenticated;
notify pgrst, 'reload schema';
