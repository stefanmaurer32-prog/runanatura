create or replace function runa_privacy_internal.access_orders(p_case uuid, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  target public.runa_privacy_cases%rowtype;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select * into target
  from public.runa_privacy_cases
  where id = p_case and request_kind = 'access' and status in ('received', 'in_review')
    and identity_method is not null;
  if not found or (target.requester_user_id is null and target.identity_method <> 'known_email') then
    raise exception using errcode = '22023', message = 'Verified open access request with a linked account or known email required';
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
      where (
        target.requester_user_id is not null and d.user_id = target.requester_user_id
      ) or (
        target.requester_user_id is null and d.user_id is null
        and pg_catalog.lower(pg_catalog.btrim(d.customer_email)) = pg_catalog.lower(pg_catalog.btrim(target.contact_email))
      )
      order by d.requested_at desc, d.id
      limit 25 offset p_offset
    ) item
  );
end;
$function$;

