create function public.runa_community_access()
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role in ('member', 'admin', 'superadmin')
  );
$$;

revoke all on function public.runa_community_access() from public, anon, authenticated;
grant execute on function public.runa_community_access() to authenticated;

create table public.runa_community_groups (
  slug text primary key check (char_length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 320),
  archived boolean not null default false,
  revision integer not null default 1 check (revision >= 1)
);

create table public.runa_community_memberships (
  group_slug text not null references public.runa_community_groups(slug),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (group_slug, user_id)
);

create table public.runa_community_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60)
);

create table public.runa_community_posts (
  id uuid primary key,
  group_slug text references public.runa_community_groups(slug),
  author_id uuid default auth.uid() references auth.users(id) on delete set null,
  author text not null check (char_length(btrim(author)) between 1 and 60),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.runa_community_replies (
  id uuid primary key,
  post_id uuid not null references public.runa_community_posts(id),
  author_id uuid default auth.uid() references auth.users(id) on delete set null,
  author text not null check (char_length(btrim(author)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index runa_community_memberships_user on public.runa_community_memberships (user_id);
create index runa_community_posts_group_date on public.runa_community_posts (group_slug, created_at desc);
create index runa_community_posts_author on public.runa_community_posts (author_id);
create index runa_community_replies_post_date on public.runa_community_replies (post_id, created_at);
create index runa_community_replies_author on public.runa_community_replies (author_id);

alter table public.runa_community_groups enable row level security;
alter table public.runa_community_memberships enable row level security;
alter table public.runa_community_profiles enable row level security;
alter table public.runa_community_posts enable row level security;
alter table public.runa_community_replies enable row level security;

revoke all on public.runa_community_groups, public.runa_community_memberships, public.runa_community_profiles,
  public.runa_community_posts, public.runa_community_replies from public, anon, authenticated;

grant select, insert on public.runa_community_groups to authenticated;
grant update (title, description, archived, revision) on public.runa_community_groups to authenticated;
grant select, insert, delete on public.runa_community_memberships to authenticated;
grant select, insert on public.runa_community_profiles to authenticated;
grant update (display_name) on public.runa_community_profiles to authenticated;
grant select (id, group_slug, author, title, body, hidden, created_at), insert (id, group_slug, title, body), update (hidden)
  on public.runa_community_posts to authenticated;
grant select (id, post_id, author, body, hidden, created_at), insert (id, post_id, body), update (hidden)
  on public.runa_community_replies to authenticated;

create policy runa_group_read on public.runa_community_groups for select to authenticated
  using ((select public.runa_community_access()));
create policy runa_group_create on public.runa_community_groups for insert to authenticated
  with check ((select public.is_admin()));
create policy runa_group_update on public.runa_community_groups for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy runa_membership_read on public.runa_community_memberships for select to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()));
create policy runa_membership_join on public.runa_community_memberships for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.runa_community_access()) and exists (
    select 1 from public.runa_community_groups g where g.slug = group_slug and not g.archived
  ));
create policy runa_membership_leave on public.runa_community_memberships for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()));

create policy runa_profile_own on public.runa_community_profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()));
create policy runa_profile_create on public.runa_community_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.runa_community_access()));
create policy runa_profile_update on public.runa_community_profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select public.runa_community_access()))
  with check (user_id = (select auth.uid()) and (select public.runa_community_access()));

create policy runa_post_read on public.runa_community_posts for select to authenticated
  using ((select public.runa_community_access()) and (not hidden or (select public.is_admin())));
create policy runa_post_create on public.runa_community_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and (select public.runa_community_access()) and (group_slug is null or exists (
    select 1 from public.runa_community_memberships m
    join public.runa_community_groups g on g.slug = m.group_slug
    where g.slug = runa_community_posts.group_slug and not g.archived and m.user_id = (select auth.uid())
  )));
create policy runa_post_moderate on public.runa_community_posts for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy runa_reply_read on public.runa_community_replies for select to authenticated
  using ((select public.runa_community_access()) and ((select public.is_admin()) or (not hidden and exists (
    select 1 from public.runa_community_posts p where p.id = post_id and not p.hidden
  ))));
create policy runa_reply_create on public.runa_community_replies for insert to authenticated
  with check (author_id = (select auth.uid()) and (select public.runa_community_access()) and exists (
    select 1 from public.runa_community_posts p
    where p.id = post_id and not p.hidden and (p.group_slug is null or exists (
      select 1 from public.runa_community_memberships m
      join public.runa_community_groups g on g.slug = m.group_slug
      where g.slug = p.group_slug and not g.archived and m.user_id = (select auth.uid())
    ))
  ));
create policy runa_reply_moderate on public.runa_community_replies for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.runa_community_set_author()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
begin
  new.author := coalesce(
    (select display_name from public.runa_community_profiles where user_id = auth.uid()),
    (select nullif(left(btrim(first_name), 60), '') from public.profiles where id = auth.uid()),
    'Mitglied'
  );
  return new;
end;
$$;

revoke all on function public.runa_community_set_author() from public, anon, authenticated;
create trigger runa_post_author before insert on public.runa_community_posts
for each row execute function public.runa_community_set_author();
create trigger runa_reply_author before insert on public.runa_community_replies
for each row execute function public.runa_community_set_author();

insert into public.runa_community_groups (slug, title, description) values
  ('wildpflanzen', 'Wildpflanzen', 'Tausche Beobachtungen und Erfahrungen mit Pflanzen aus, die dir draussen begegnen.'),
  ('naturkosmetik', 'Naturkosmetik', 'Teile Ideen zu natürlichen Zutaten und selbst gemachter Pflege.'),
  ('waldwissen', 'Waldwissen', 'Teile Fragen und Entdeckungen rund um den Wald.'),
  ('naturerlebnisse', 'Naturerlebnisse', 'Erzähle von deinen Spaziergängen, Auszeiten und Erlebnissen draussen.');
