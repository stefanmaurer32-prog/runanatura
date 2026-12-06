create function runa_privacy_internal.access_orders(p_case uuid, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  subject_id uuid;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select requester_user_id into subject_id
  from public.runa_privacy_cases
  where id = p_case and request_kind = 'access' and status in ('received', 'in_review')
    and identity_method is not null;
  if subject_id is null then
    raise exception using errcode = '22023', message = 'Verified open access request with linked account required';
  end if;

  if p_offset is null or p_offset < 0 or p_offset % 25 <> 0 then
    raise exception using errcode = '22023', message = 'Invalid orders offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      pg_catalog.to_jsonb(item) - 'requested_at' order by item.requested_at desc, item.id
    ), '[]'::jsonb)
    from (
      select d.id, d.requested_at, d.item_title, d.item_kind, d.customer_email,
        (d.requested_at at time zone 'Europe/Zurich')::date as requested_on,
        d.state, d.price_rappen, d.billing_period
      from public.runa_digital_orders d
      where d.user_id = subject_id
      order by d.requested_at desc, d.id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_orders(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_orders(uuid, integer) to authenticated;

create function public.runa_privacy_access_orders(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_orders(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_orders(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_orders(uuid, integer) to authenticated;
