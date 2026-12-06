create table public.runa_cms_redirects (
  source_slug text primary key
    check (char_length(source_slug) between 1 and 100 and source_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  target_slug text not null
    check (char_length(target_slug) between 1 and 100 and target_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  permanent boolean not null default false,
  active boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  check (source_slug <> target_slug)
);

alter table public.runa_cms_redirects enable row level security;

revoke all on public.runa_cms_redirects from public, anon, authenticated;
grant select (source_slug, target_slug, permanent, active) on public.runa_cms_redirects to anon;
grant select, insert, update on public.runa_cms_redirects to authenticated;

create policy runa_cms_redirect_admin on public.runa_cms_redirects
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy runa_cms_redirect_public on public.runa_cms_redirects
  for select to anon, authenticated
  using (
    active
    and not exists (select 1 from public.cms_published_pages p where p.slug = source_slug)
    and exists (select 1 from public.cms_published_pages p where p.slug = target_slug)
  );

notify pgrst, 'reload schema';
