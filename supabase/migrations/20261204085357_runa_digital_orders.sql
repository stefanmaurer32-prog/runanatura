create table public.runa_digital_orders (
  id uuid primary key,
  user_id uuid references auth.users(id) on delete set null,
  customer_email text not null,
  item_kind text not null check (item_kind in ('audio','course','package')),
  item_id text not null,
  item_title text not null,
  price_rappen integer not null check (price_rappen between 1 and 999999),
  billing_period text,
  state text not null default 'requested' check (state in ('requested','completed','cancelled')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  payment_reference text check (char_length(btrim(payment_reference)) between 1 and 120),
  check ((item_kind = 'package' and billing_period in ('einmalig','monat','jahr') and billing_period is not null)
    or (item_kind <> 'package' and billing_period is null)),
  check ((state = 'requested' and resolved_at is null) or (state <> 'requested' and resolved_at is not null)),
  check ((state = 'completed') = (payment_reference is not null))
);

create unique index runa_one_open_order on public.runa_digital_orders(user_id,item_kind,item_id) where state='requested';
create index runa_digital_order_owner on public.runa_digital_orders(user_id,requested_at desc);
create index runa_digital_order_queue on public.runa_digital_orders(state,requested_at desc);
alter table public.runa_digital_orders enable row level security;
revoke all on public.runa_digital_orders from public, anon, authenticated;
grant select on public.runa_digital_orders to authenticated;
create policy runa_order_read on public.runa_digital_orders for select to authenticated
using ((select public.is_admin()) or (user_id=(select auth.uid()) and (select public.runa_community_access())));

create function runa_member_access.digital_offer(p_kind text,p_item text)
returns table(item_title text,price_rappen integer,billing_period text)
language sql stable security definer
set search_path = ''
as $function$
  select a.title,a.price_rappen,null::text from public.runa_audio_entries a
  where p_kind='audio' and a.id=p_item and a.kind<>'insight' and a.visible and a.lifecycle='active'
    and a.uploaded_at is not null and (a.release_at is null or a.release_at<=now())
    and not a.package_only and a.price_rappen>0 and (select public.runa_community_access())
  union all
  select p.title,r.price_rappen,null::text from public.runa_course_publications p
  join public.runa_course_access_settings r on r.slug=p.slug
  where p_kind='course' and p.slug=p_item and p.visible and not r.package_only
    and r.price_rappen>0 and (select public.runa_community_access())
  union all
  select p.name,p.price_rappen,p.billing_period from public.runa_membership_packages p
  where p_kind='package' and p.id::text=p_item and p.listed and p.price_rappen>0
    and (select public.runa_community_access());
$function$;
revoke all on function runa_member_access.digital_offer(text,text) from public, anon, authenticated;
grant execute on function runa_member_access.digital_offer(text,text) to authenticated;

create function public.runa_digital_offer(p_kind text,p_item text)
returns table(item_title text,price_rappen integer,billing_period text)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.digital_offer(p_kind,p_item);
$function$;
revoke all on function public.runa_digital_offer(text,text) from public, anon, authenticated;
grant execute on function public.runa_digital_offer(text,text) to authenticated;

create function runa_member_access.request_digital_order(
  p_id uuid,p_kind text,p_item text,p_seen_price integer,p_seen_period text
)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_email text;
  offer record;
begin
  if v_user is null or public.runa_community_access() is distinct from true or p_id is null then return 'unavailable'; end if;
  select lower(u.email) into v_email from auth.users u
  where u.id=v_user and u.email_confirmed_at is not null and u.is_anonymous is false;
  if v_email is null then return 'unavailable'; end if;

  if exists(select 1 from public.runa_digital_orders o where o.id=p_id and o.user_id=v_user) then return 'existing'; end if;
  select * into offer from runa_member_access.digital_offer(p_kind,p_item);
  if not found then return 'unavailable'; end if;
  if offer.price_rappen is distinct from p_seen_price or offer.billing_period is distinct from p_seen_period then
    return 'changed';
  end if;

  if (p_kind='course' and runa_member_access.can_read_course(p_item))
    or (p_kind='audio' and exists(select 1 from public.runa_playable_audio(p_item)))
    or (p_kind='package' and exists (
      select 1 from public.runa_membership_assignments a where a.user_id=v_user and a.package_id::text=p_item
      and a.revoked_at is null and a.starts_at<=now() and a.expires_at is null
    )) then return 'available'; end if;

  insert into public.runa_digital_orders(id,user_id,customer_email,item_kind,item_id,item_title,price_rappen,billing_period)
  values(p_id,v_user,v_email,p_kind,p_item,offer.item_title,offer.price_rappen,offer.billing_period)
  on conflict do nothing;
  if found then return 'requested'; end if;
  if exists(select 1 from public.runa_digital_orders o where o.user_id=v_user and (
    o.id=p_id or (o.item_kind=p_kind and o.item_id=p_item and o.state='requested')
  )) then return 'existing'; end if;
  return 'unavailable';
end;
$function$;
revoke all on function runa_member_access.request_digital_order(uuid,text,text,integer,text) from public, anon, authenticated;
grant execute on function runa_member_access.request_digital_order(uuid,text,text,integer,text) to authenticated;

create function public.runa_request_digital_order(p_id uuid,p_kind text,p_item text,p_seen_price integer,p_seen_period text)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.request_digital_order(p_id,p_kind,p_item,p_seen_price,p_seen_period);
$function$;
revoke all on function public.runa_request_digital_order(uuid,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.runa_request_digital_order(uuid,text,text,integer,text) to authenticated;

create function runa_member_access.resolve_digital_order(p_id uuid,p_operation text,p_reference text)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_admin boolean := public.is_admin();
  item public.runa_digital_orders%rowtype;
  current_email text;
  reference text := btrim(p_reference);
  duration interval;
begin
  if v_actor is null or public.runa_community_access() is distinct from true then return 'unavailable'; end if;
  if p_operation is null or p_operation not in ('complete','cancel') then return 'unavailable'; end if;
  if p_operation='complete' and v_admin is distinct from true then return 'unavailable'; end if;

  select * into item from public.runa_digital_orders o
  where o.id=p_id and (v_admin is true or o.user_id=v_actor) for update;
  if not found then return 'unavailable'; end if;

  if p_operation='cancel' then
    if item.state='cancelled' then return 'cancelled'; end if;
    if item.state<>'requested' then return 'conflict'; end if;
    update public.runa_digital_orders set state='cancelled',resolved_at=now(),resolved_by=v_actor where id=item.id;
    return 'cancelled';
  end if;

  if reference is null or char_length(reference) not between 1 and 120 then return 'reference'; end if;
  if item.state='completed' then return 'completed'; end if;
  if item.state<>'requested' then return 'conflict'; end if;
  if not exists(select 1 from runa_member_access.digital_offer(item.item_kind,item.item_id)) then return 'offer-unavailable'; end if;

  select lower(u.email) into current_email from auth.users u join public.user_roles r on r.user_id=u.id
  where u.id=item.user_id and u.email_confirmed_at is not null and u.is_anonymous is false
    and r.role in ('member','admin','superadmin');
  if current_email is null then return 'member-unavailable'; end if;

  if item.item_kind='audio' then
    insert into public.runa_audio_entitlements(entry_id,user_id,email) values(item.item_id,item.user_id,current_email)
    on conflict (entry_id,user_id) do nothing;
  elsif item.item_kind='course' then
    insert into public.runa_course_entitlements(slug,user_id,email) values(item.item_id,item.user_id,current_email)
    on conflict (slug,user_id) do nothing;
  else
    duration := case item.billing_period when 'monat' then interval '1 month' when 'jahr' then interval '1 year' else null end;
    insert into public.runa_membership_assignments as current_membership (package_id,user_id,email,expires_at)
    values(item.item_id::uuid,item.user_id,current_email,
      ((now() at time zone 'Europe/Zurich')+duration) at time zone 'Europe/Zurich')
    on conflict (package_id,user_id) do update set
      email=excluded.email,revoked_at=null,
      starts_at=case when current_membership.revoked_at is null and
        (current_membership.expires_at is null or current_membership.expires_at>now())
        then current_membership.starts_at else now() end,
      expires_at=case
        when current_membership.revoked_at is null and current_membership.expires_at is null then null
        when current_membership.revoked_at is null and current_membership.expires_at>now()
          then ((current_membership.expires_at at time zone 'Europe/Zurich')+duration) at time zone 'Europe/Zurich'
        else excluded.expires_at end;
  end if;

  update public.runa_digital_orders set state='completed',resolved_at=now(),resolved_by=v_actor,payment_reference=reference
  where id=item.id;
  return 'completed';
end;
$function$;
revoke all on function runa_member_access.resolve_digital_order(uuid,text,text) from public, anon, authenticated;
grant execute on function runa_member_access.resolve_digital_order(uuid,text,text) to authenticated;

create function public.runa_resolve_digital_order(p_id uuid,p_operation text,p_reference text default null)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.resolve_digital_order(p_id,p_operation,p_reference);
$function$;
revoke all on function public.runa_resolve_digital_order(uuid,text,text) from public, anon, authenticated;
grant execute on function public.runa_resolve_digital_order(uuid,text,text) to authenticated;

notify pgrst, 'reload schema';
