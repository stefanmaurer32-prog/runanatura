-- A published offer snapshot contains only the fields the admin previews for visitors.
create table public.runa_public_learning_offers (
  slug text primary key references public.runa_course_publications(slug) on delete cascade,
  title text not null,
  summary text not null,
  is_workbook boolean not null,
  details jsonb not null check (
    jsonb_typeof(details)='object'
    and details - array['coverImage','audience','prerequisites','offerHighlights','offerFlow','previewTitle','previewText'] = '{}'::jsonb
  )
);
alter table public.runa_public_learning_offers enable row level security;
revoke all on public.runa_public_learning_offers from public, anon, authenticated;
grant select (slug,title,summary,is_workbook,details) on public.runa_public_learning_offers to anon, authenticated;
create policy runa_public_learning_offers_read on public.runa_public_learning_offers
  for select to anon, authenticated using (true);

create function runa_member_access.set_public_learning_offer(p_slug text,p_published_at timestamptz,p_show boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  item public.runa_course_publications%rowtype;
begin
  if auth.uid() is null or public.is_admin() is distinct from true or p_show is null then return false; end if;

  if not p_show then
    delete from public.runa_public_learning_offers o where o.slug=p_slug;
    return true;
  end if;

  select p.* into item from public.runa_course_publications p
  where p.slug=p_slug and p.visible and p.published_at=p_published_at for share;
  if not found then return false; end if;

  insert into public.runa_public_learning_offers (slug,title,summary,is_workbook,details)
  values (item.slug,item.title,item.summary,item.is_workbook,jsonb_strip_nulls(jsonb_build_object(
    'coverImage',item.details->'coverImage','audience',item.details->'audience',
    'prerequisites',item.details->'prerequisites','offerHighlights',item.details->'offerHighlights',
    'offerFlow',item.details->'offerFlow','previewTitle',item.details->'previewTitle','previewText',item.details->'previewText'
  )))
  on conflict (slug) do update
    set title=excluded.title,summary=excluded.summary,is_workbook=excluded.is_workbook,details=excluded.details;
  return true;
end;
$function$;
revoke all on function runa_member_access.set_public_learning_offer(text,timestamptz,boolean) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.set_public_learning_offer(text,timestamptz,boolean) to authenticated;

create function public.runa_set_public_learning_offer(p_slug text,p_published_at timestamptz,p_show boolean)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_public_learning_offer(p_slug,p_published_at,p_show);
$function$;
revoke all on function public.runa_set_public_learning_offer(text,timestamptz,boolean) from public, anon, authenticated, service_role;
grant execute on function public.runa_set_public_learning_offer(text,timestamptz,boolean) to authenticated;

-- A hidden or changed edition needs its own explicit approval.
create function runa_member_access.withdraw_public_learning_offer()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
begin
  delete from public.runa_public_learning_offers o where o.slug=new.slug;
  return new;
end;
$function$;
revoke all on function runa_member_access.withdraw_public_learning_offer() from public, anon, authenticated, service_role;

create trigger runa_withdraw_public_learning_offer
after update on public.runa_course_publications for each row
when (not new.visible or
  (old.title,old.summary,old.body,old.curriculum,old.is_workbook,old.details,old.version,old.published_at)
  is distinct from
  (new.title,new.summary,new.body,new.curriculum,new.is_workbook,new.details,new.version,new.published_at))
execute function runa_member_access.withdraw_public_learning_offer();

notify pgrst, 'reload schema';
