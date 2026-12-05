alter table public.runa_public_learning_offers
  add column listed boolean not null default false;

grant select (listed) on public.runa_public_learning_offers to anon, authenticated;
alter policy runa_public_learning_offers_read on public.runa_public_learning_offers using (listed);

-- The directory reads listed snapshots through RLS. An exact link can read its own approved snapshot.
create schema runa_public_learning;
revoke all on schema runa_public_learning from public, anon, authenticated, service_role;
grant usage on schema runa_public_learning to anon, authenticated;

create function runa_public_learning.get_offer(p_slug text)
returns table(title text,summary text,is_workbook boolean,details jsonb,listed boolean)
language sql stable security definer
set search_path = ''
as $function$
  select o.title,o.summary,o.is_workbook,o.details,o.listed
  from public.runa_public_learning_offers o where o.slug=p_slug;
$function$;
revoke all on function runa_public_learning.get_offer(text) from public, anon, authenticated, service_role;
grant execute on function runa_public_learning.get_offer(text) to anon, authenticated;

create function public.runa_get_public_learning_offer(p_slug text)
returns table(title text,summary text,is_workbook boolean,details jsonb,listed boolean)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_public_learning.get_offer(p_slug);
$function$;
revoke all on function public.runa_get_public_learning_offer(text) from public, anon, authenticated, service_role;
grant execute on function public.runa_get_public_learning_offer(text) to anon, authenticated;

create function runa_member_access.set_public_learning_listing(p_slug text,p_published_at timestamptz,p_listed boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true or p_listed is null then return false; end if;
  perform 1 from public.runa_course_publications p
  where p.slug=p_slug and p.visible and p.published_at=p_published_at for share;
  if not found then return false; end if;

  update public.runa_public_learning_offers o set listed=p_listed where o.slug=p_slug;
  return found;
end;
$function$;
revoke all on function runa_member_access.set_public_learning_listing(text,timestamptz,boolean) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.set_public_learning_listing(text,timestamptz,boolean) to authenticated;

create function public.runa_set_public_learning_listing(p_slug text,p_published_at timestamptz,p_listed boolean)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_public_learning_listing(p_slug,p_published_at,p_listed);
$function$;
revoke all on function public.runa_set_public_learning_listing(text,timestamptz,boolean) from public, anon, authenticated, service_role;
grant execute on function public.runa_set_public_learning_listing(text,timestamptz,boolean) to authenticated;

notify pgrst, 'reload schema';
