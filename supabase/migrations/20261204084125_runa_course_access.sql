create table public.runa_course_access_settings (
  slug text primary key references public.runa_course_drafts(slug) on delete cascade,
  price_rappen integer not null default 0 check (price_rappen between 0 and 999999),
  package_only boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  check (not package_only or price_rappen = 0)
);

create table public.runa_membership_courses (
  package_id uuid not null references public.runa_membership_packages(id) on delete cascade,
  slug text not null references public.runa_course_drafts(slug) on delete cascade,
  primary key(package_id,slug)
);
create index runa_membership_courses_slug on public.runa_membership_courses(slug);

create table public.runa_course_entitlements (
  slug text not null references public.runa_course_drafts(slug) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  granted_at timestamptz not null default now(),
  primary key(slug,user_id)
);
create index runa_course_entitlements_user on public.runa_course_entitlements(user_id);

alter table public.runa_course_access_settings enable row level security;
alter table public.runa_membership_courses enable row level security;
alter table public.runa_course_entitlements enable row level security;
revoke all on public.runa_course_access_settings, public.runa_membership_courses, public.runa_course_entitlements
  from public, anon, authenticated;

grant select on public.runa_course_access_settings, public.runa_membership_courses, public.runa_course_entitlements to authenticated;
grant insert (slug,price_rappen,package_only), update (price_rappen,package_only,revision)
  on public.runa_course_access_settings to authenticated;
grant insert, delete on public.runa_membership_courses to authenticated;
grant delete on public.runa_course_entitlements to authenticated;

create policy runa_course_access_admin on public.runa_course_access_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy runa_membership_courses_admin on public.runa_membership_courses for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy runa_course_entitlement_admin on public.runa_course_entitlements for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function runa_member_access.can_read_course(p_slug text)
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
      select 1 from public.runa_membership_courses link
      join public.runa_membership_assignments assigned on assigned.package_id = link.package_id
      where link.slug = p_slug and assigned.user_id = auth.uid()
        and assigned.revoked_at is null and assigned.starts_at <= now()
        and (assigned.expires_at is null or assigned.expires_at > now())
    )
  );
$function$;
revoke all on function runa_member_access.can_read_course(text) from public, anon, authenticated;
grant execute on function runa_member_access.can_read_course(text) to authenticated;

alter policy runa_course_publication_read on public.runa_course_publications
  using ((select public.is_admin()) or (visible and runa_member_access.can_read_course(slug)));

-- Publish only catalogue fields to members who cannot yet open the course.
create function runa_member_access.course_catalog(p_slug text)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[])
language sql stable security definer
set search_path = ''
as $function$
  select item.slug, item.title, item.summary, item.curriculum is not null,
    coalesce(rule.price_rappen,0), coalesce(rule.package_only,false), runa_member_access.can_read_course(item.slug),
    array(
      select p.name from public.runa_membership_courses linked
      join public.runa_membership_packages p on p.id = linked.package_id
      where linked.slug = item.slug and p.listed order by p.name
    )
  from public.runa_course_publications item
  left join public.runa_course_access_settings rule on rule.slug = item.slug
  where item.visible and (p_slug is null or item.slug = p_slug)
    and auth.uid() is not null and (select public.runa_community_access())
  order by item.published_at desc, item.slug;
$function$;
revoke all on function runa_member_access.course_catalog(text) from public, anon, authenticated;
grant execute on function runa_member_access.course_catalog(text) to authenticated;

create function public.runa_course_catalog(p_slug text default null)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[])
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.course_catalog(p_slug);
$function$;
revoke all on function public.runa_course_catalog(text) from public, anon, authenticated;
grant execute on function public.runa_course_catalog(text) to authenticated;

create function runa_member_access.grant_course(p_slug text,p_email text)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member_id uuid;
  member_email text := lower(btrim(p_email));
begin
  if auth.uid() is null or public.is_admin() is distinct from true then return false; end if;
  perform 1 from public.runa_course_access_settings where slug=p_slug and price_rappen>0 for share;
  if not found then return false; end if;

  select u.id into member_id from auth.users u join public.user_roles r on r.user_id=u.id
  where lower(u.email)=member_email and u.email_confirmed_at is not null
    and u.is_anonymous is false and r.role in ('member','admin','superadmin')
  order by u.id limit 1;
  if member_id is null then return false; end if;

  insert into public.runa_course_entitlements(slug,user_id,email)
  values (p_slug,member_id,member_email)
  on conflict (slug,user_id) do update set email=excluded.email;
  return true;
end;
$function$;
revoke all on function runa_member_access.grant_course(text,text) from public, anon, authenticated;
grant execute on function runa_member_access.grant_course(text,text) to authenticated;

create function public.runa_grant_course(p_slug text,p_email text)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.grant_course(p_slug,p_email);
$function$;
revoke all on function public.runa_grant_course(text,text) from public, anon, authenticated;
grant execute on function public.runa_grant_course(text,text) to authenticated;

notify pgrst, 'reload schema';
