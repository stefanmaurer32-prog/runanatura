create table public.runa_course_access_windows (
  slug text not null references public.runa_course_drafts(slug) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  starts_on date not null,
  ends_on date not null,
  primary key(slug,user_id),
  check(isfinite(starts_on) and isfinite(ends_on) and ends_on>=starts_on)
);
alter table public.runa_course_access_windows enable row level security;
revoke all on public.runa_course_access_windows from public, anon, authenticated;
grant select,delete on public.runa_course_access_windows to authenticated;
create policy runa_course_access_windows_read on public.runa_course_access_windows for select to authenticated
using ((select public.is_admin()) or (user_id=(select auth.uid()) and (select public.runa_community_access())));
create policy runa_course_access_windows_delete on public.runa_course_access_windows for delete to authenticated
using ((select public.is_admin()));

create or replace function runa_member_access.can_read_course(p_slug text)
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
        and (now() at time zone 'Europe/Zurich')::date between w.starts_on and w.ends_on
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
create function runa_member_access.set_course_access_window(p_slug text,p_email text,p_start date,p_end date)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  member_id uuid;
  member_email text := lower(btrim(p_email));
begin
  if auth.uid() is null or public.is_admin() is distinct from true then return 'unavailable'; end if;
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
    or p_end<p_start or p_end<(now() at time zone 'Europe/Zurich')::date then return 'dates'; end if;
  perform 1 from public.runa_course_access_settings
    where slug=p_slug and (price_rappen>0 or package_only) for share;
  if not found then return 'unavailable'; end if;

  select u.id into member_id from auth.users u join public.user_roles r on r.user_id=u.id
  where lower(u.email)=member_email and u.email_confirmed_at is not null
    and u.is_anonymous is false and r.role in ('member','admin','superadmin')
  order by u.id limit 1;
  if member_id is null then return 'member'; end if;

  insert into public.runa_course_access_windows(slug,user_id,email,starts_on,ends_on)
  values (p_slug,member_id,member_email,p_start,p_end)
  on conflict (slug,user_id) do update
    set email=excluded.email,starts_on=excluded.starts_on,ends_on=excluded.ends_on;
  return 'saved';
end;
$function$;
revoke all on function runa_member_access.set_course_access_window(text,text,date,date) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.set_course_access_window(text,text,date,date) to authenticated;

create function public.runa_set_course_access_window(p_slug text,p_email text,p_start date,p_end date)
returns text language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_course_access_window(p_slug,p_email,p_start,p_end);
$function$;
revoke all on function public.runa_set_course_access_window(text,text,date,date) from public, anon, authenticated, service_role;
grant execute on function public.runa_set_course_access_window(text,text,date,date) to authenticated;

notify pgrst, 'reload schema';
