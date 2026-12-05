create table public.runa_course_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_drafts(slug) on delete cascade,
  primary key (user_id,slug)
);

create index runa_course_favorites_slug on public.runa_course_favorites(slug);

alter table public.runa_course_favorites enable row level security;
revoke all on public.runa_course_favorites from public, anon, authenticated;
grant select, delete on public.runa_course_favorites to authenticated;
grant insert (slug) on public.runa_course_favorites to authenticated;

create policy runa_course_favorites_read on public.runa_course_favorites
  for select to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));

create policy runa_course_favorites_add on public.runa_course_favorites
  for insert to authenticated
  with check (
    user_id=(select auth.uid())
    and exists (select 1 from public.runa_course_catalog(runa_course_favorites.slug))
  );

create policy runa_course_favorites_remove on public.runa_course_favorites
  for delete to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));

notify pgrst, 'reload schema';
