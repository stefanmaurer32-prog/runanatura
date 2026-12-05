create table public.runa_common_course_starts (
  slug text primary key references public.runa_course_drafts(slug) on delete cascade,
  starts_on date not null check (isfinite(starts_on))
);

alter table public.runa_common_course_starts enable row level security;
revoke all on public.runa_common_course_starts from public, anon, authenticated;
grant select on public.runa_common_course_starts to authenticated;
create policy runa_common_course_starts_admin on public.runa_common_course_starts
  for select to authenticated using ((select public.is_admin()));

-- Entitlement and readiness are separate. Orders must recognise a confirmed purchase before the shared start.
create function runa_member_access.has_course_access(p_slug text,p_at timestamptz)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select auth.uid() is not null and public.runa_community_access() and (
    public.is_admin()
    or not exists (
      select 1 from public.runa_course_access_settings rule
      where rule.slug = p_slug and (rule.price_rappen > 0 or rule.package_only)
    )
    or exists (
      select 1 from public.runa_course_entitlements e
      where e.slug = p_slug and e.user_id = auth.uid()
    )
    or exists (
      select 1 from public.runa_course_access_windows w
      where w.slug = p_slug and w.user_id = auth.uid()
        and (p_at at time zone 'Europe/Zurich')::date between w.starts_on and w.ends_on
    )
    or exists (
      select 1 from public.runa_membership_courses link
      join public.runa_membership_assignments assigned on assigned.package_id = link.package_id
      where link.slug = p_slug and assigned.user_id = auth.uid()
        and assigned.revoked_at is null and assigned.starts_at <= p_at
        and (assigned.expires_at is null or assigned.expires_at > p_at)
    )
  );
$function$;
revoke all on function runa_member_access.has_course_access(text,timestamptz) from public, anon, authenticated, service_role;

create or replace function runa_member_access.can_read_course(p_slug text)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select runa_member_access.has_course_access(p_slug,now()) and (
    public.is_admin() or not exists (
      select 1 from public.runa_common_course_starts s where s.slug=p_slug
      and s.starts_on>(now() at time zone 'Europe/Zurich')::date
    )
  );
$function$;

create or replace function runa_member_access.request_digital_order(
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

  if (p_kind='course' and runa_member_access.has_course_access(p_item,greatest(now(),(
    select s.starts_on::timestamp at time zone 'Europe/Zurich'
    from public.runa_common_course_starts s where s.slug=p_item
  ))))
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
create function runa_member_access.set_common_course_start(p_slug text,p_expected date,p_start date)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  current_start date;
  day date := (now() at time zone 'Europe/Zurich')::date;
begin
  if auth.uid() is null or public.is_admin() is distinct from true
     or (p_start is not null and (not isfinite(p_start) or p_start<day)) then return false; end if;

  -- Direct and scheduled publication both lock the same draft.
  perform 1 from public.runa_course_drafts d where d.slug=p_slug and not d.is_template for update;
  if not found then return false; end if;

  select s.starts_on into current_start from public.runa_common_course_starts s where s.slug=p_slug;
  if current_start is distinct from p_expected then return false; end if;
  if exists(select 1 from public.runa_course_publications p where p.slug=p_slug)
     and (current_start is null or current_start<=day) then return false; end if;

  if p_start is null then
    delete from public.runa_common_course_starts s where s.slug=p_slug;
  else
    insert into public.runa_common_course_starts(slug,starts_on) values (p_slug,p_start)
    on conflict (slug) do update set starts_on=excluded.starts_on;
  end if;
  return true;
end;
$function$;
revoke all on function runa_member_access.set_common_course_start(text,date,date) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.set_common_course_start(text,date,date) to authenticated;

create function public.runa_set_common_course_start(p_slug text,p_expected date,p_start date)
returns boolean language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_common_course_start(p_slug,p_expected,p_start);
$function$;
revoke all on function public.runa_set_common_course_start(text,date,date) from public, anon, authenticated, service_role;
grant execute on function public.runa_set_common_course_start(text,date,date) to authenticated;

create function runa_member_access.get_upcoming_course_start(p_slug text)
returns table(starts_on date,has_access boolean)
language sql stable security definer
set search_path = ''
as $function$
  select s.starts_on,runa_member_access.has_course_access(s.slug,s.starts_on::timestamp at time zone 'Europe/Zurich')
  from public.runa_common_course_starts s
  join public.runa_course_publications p on p.slug=s.slug and p.visible
  where s.slug=p_slug and s.starts_on>(now() at time zone 'Europe/Zurich')::date
    and auth.uid() is not null and public.runa_community_access() is true;
$function$;
revoke all on function runa_member_access.get_upcoming_course_start(text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.get_upcoming_course_start(text) to authenticated;

create function public.runa_get_upcoming_course_start(p_slug text)
returns table(starts_on date,has_access boolean)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.get_upcoming_course_start(p_slug);
$function$;
revoke all on function public.runa_get_upcoming_course_start(text) from public, anon, authenticated, service_role;
grant execute on function public.runa_get_upcoming_course_start(text) to authenticated;

notify pgrst, 'reload schema';
