create table public.runa_audio_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 90)
);
create unique index runa_audio_categories_name on public.runa_audio_categories (lower(btrim(name)));

insert into public.runa_audio_categories (name) values
  ('Geführte Meditationen'), ('Klangreisen'), ('Atemübungen'), ('Einschlafmeditationen'),
  ('Entspannung'), ('Naturmeditationen'), ('Affirmationen'), ('Selbstliebe und Persönlichkeitsentwicklung');

alter table public.runa_audio_categories enable row level security;
revoke all on public.runa_audio_categories from public, anon, authenticated;
grant select, insert, update, delete on public.runa_audio_categories to authenticated;
create policy runa_audio_categories_read on public.runa_audio_categories
for select to authenticated using ((select public.runa_community_access()));
create policy runa_audio_categories_admin on public.runa_audio_categories
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

alter table public.runa_audio_entries
  add column category_id uuid references public.runa_audio_categories(id) on delete set null,
  add column cover_key text,
  add column duration_seconds integer check (duration_seconds between 1 and 43200),
  add column release_at timestamptz,
  add column price_rappen integer not null default 0 check (price_rappen between 0 and 100000),
  drop constraint runa_audio_entries_check,
  add constraint runa_audio_entry_file check (
    (kind = 'insight' and widget_url is not null and audio_key is null and uploaded_at is null and price_rappen = 0)
    or (kind in ('mp3', 'wav', 'm4a') and widget_url is null and source_url is null and audio_key is not null
      and audio_key ~ ('^audiothek/' || id || '/[a-f0-9]{64}[.]' || kind || '$')
      and (not visible or uploaded_at is not null))
  ),
  add constraint runa_audio_entry_cover check (
    cover_key is null or cover_key ~ ('^audiothek/' || id || '/cover-[a-f0-9]{64}[.](jpg|png|webp)$')
  );
create index runa_audio_entries_category on public.runa_audio_entries (category_id);
grant insert (category_id, duration_seconds) on public.runa_audio_entries to authenticated;
grant update (category_id, cover_key, duration_seconds, release_at, price_rappen, kind, audio_key)
on public.runa_audio_entries to authenticated;

alter policy runa_audio_read on public.runa_audio_entries using (
  (select public.is_admin())
  or (visible and (release_at is null or release_at <= now()) and (select public.runa_community_access()))
);
alter policy runa_audio_edit on public.runa_audio_entries with check (
  (select public.is_admin())
  and (not visible or kind = 'insight' or exists (
    select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = runa_audio_entries.audio_key
  ))
  and (cover_key is null or exists (
    select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = runa_audio_entries.cover_key
  ))
);

create or replace function public.runa_confirm_audio_upload(p_id text, p_key text)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  affected integer;
begin
  if public.is_admin() is distinct from true then return false; end if;
  update public.runa_audio_entries a set uploaded_at = coalesce(a.uploaded_at, now())
  where a.id = p_id and a.kind <> 'insight' and a.audio_key = p_key and exists (
    select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = a.audio_key
  );
  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;

create function public.runa_replace_audio_asset(
  p_id text, p_revision integer, p_key text, p_kind text, p_duration_seconds integer
)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  affected integer;
begin
  if public.is_admin() is distinct from true or p_kind is null then return false; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'meditations' and name = p_key) then
    return false;
  end if;

  if p_kind = 'cover' then
    update public.runa_audio_entries
      set cover_key = p_key, revision = revision + 1
    where id = p_id and revision = p_revision;
  elsif p_kind in ('mp3', 'wav', 'm4a') and p_duration_seconds between 1 and 43200 then
    update public.runa_audio_entries
      set audio_key = p_key, kind = p_kind, duration_seconds = p_duration_seconds,
        uploaded_at = now(), revision = revision + 1
    where id = p_id and revision = p_revision and kind <> 'insight';
  else
    return false;
  end if;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;
revoke all on function public.runa_replace_audio_asset(text, integer, text, text, integer) from public, anon, authenticated;
grant execute on function public.runa_replace_audio_asset(text, integer, text, text, integer) to authenticated;

create table public.runa_audio_entitlements (
  entry_id text not null references public.runa_audio_entries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  granted_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);
create index runa_audio_entitlements_user on public.runa_audio_entitlements (user_id);
alter table public.runa_audio_entitlements enable row level security;
revoke all on public.runa_audio_entitlements from public, anon, authenticated;
grant select on public.runa_audio_entitlements to authenticated;
create policy runa_audio_entitlements_read on public.runa_audio_entitlements for select to authenticated
using ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.runa_community_access())));

create function runa_member_access.manage_audio_entitlement(p_entry text, p_email text, p_grant boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_email text := lower(btrim(p_email));
begin
  if auth.uid() is null or public.is_admin() is distinct from true or p_grant is null then return false; end if;
  if not p_grant then
    delete from public.runa_audio_entitlements where entry_id = p_entry and email = v_email;
    return found;
  end if;

  select u.id into v_user_id from auth.users u
    join public.user_roles r on r.user_id = u.id
  where lower(u.email) = v_email and u.email_confirmed_at is not null and r.role in ('member','admin','superadmin')
  order by u.id limit 1;
  if v_user_id is null then return false; end if;

  insert into public.runa_audio_entitlements(entry_id, user_id, email)
  select id, v_user_id, v_email from public.runa_audio_entries where id = p_entry and price_rappen > 0
  on conflict (entry_id, user_id) do update set email = excluded.email;
  return found;
end;
$function$;
revoke all on function runa_member_access.manage_audio_entitlement(text, text, boolean) from public, anon, authenticated;
grant execute on function runa_member_access.manage_audio_entitlement(text, text, boolean) to authenticated;

create function public.runa_manage_audio_entitlement(p_entry text, p_email text, p_grant boolean)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.manage_audio_entitlement(p_entry, p_email, p_grant);
$function$;
revoke all on function public.runa_manage_audio_entitlement(text, text, boolean) from public, anon, authenticated;
grant execute on function public.runa_manage_audio_entitlement(text, text, boolean) to authenticated;

create table public.runa_audio_listening (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id text not null references public.runa_audio_entries(id) on delete cascade,
  favorite boolean not null default false,
  resume_seconds integer not null default 0 check (resume_seconds between 0 and 43200),
  media_version text not null default '' check (char_length(media_version) <= 80),
  primary key (user_id, entry_id)
);
create index runa_audio_listening_entry on public.runa_audio_listening (entry_id);
alter table public.runa_audio_listening enable row level security;
revoke all on public.runa_audio_listening from public, anon, authenticated;
grant select, insert, update on public.runa_audio_listening to authenticated;
create policy runa_audio_listening_owner on public.runa_audio_listening
for all to authenticated
using (user_id = (select auth.uid()) and (select public.runa_community_access()))
with check (user_id = (select auth.uid()) and (select public.runa_community_access())
  and exists (select 1 from public.runa_audio_entries a where a.id = entry_id and a.visible
    and (a.release_at is null or a.release_at <= now())));

create table public.runa_audio_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create index runa_audio_playlists_owner on public.runa_audio_playlists (user_id);
alter table public.runa_audio_playlists enable row level security;
revoke all on public.runa_audio_playlists from public, anon, authenticated;
grant select, insert, update, delete on public.runa_audio_playlists to authenticated;
create policy runa_audio_playlists_owner on public.runa_audio_playlists
for all to authenticated
using (user_id = (select auth.uid()) and (select public.runa_community_access()))
with check (user_id = (select auth.uid()) and (select public.runa_community_access()));

create table public.runa_audio_playlist_items (
  playlist_id uuid not null references public.runa_audio_playlists(id) on delete cascade,
  entry_id text not null references public.runa_audio_entries(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (playlist_id, entry_id)
);
create index runa_audio_playlist_items_entry on public.runa_audio_playlist_items (entry_id);
alter table public.runa_audio_playlist_items enable row level security;
revoke all on public.runa_audio_playlist_items from public, anon, authenticated;
grant select, insert, delete on public.runa_audio_playlist_items to authenticated;
create policy runa_audio_playlist_items_owner on public.runa_audio_playlist_items
for all to authenticated
using (exists (select 1 from public.runa_audio_playlists p where p.id = playlist_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.runa_audio_playlists p where p.id = playlist_id and p.user_id = (select auth.uid()))
  and exists (select 1 from public.runa_audio_entries a where a.id = entry_id and a.visible
    and (a.release_at is null or a.release_at <= now())));

notify pgrst, 'reload schema';
