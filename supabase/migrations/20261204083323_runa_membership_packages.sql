alter table public.runa_audio_entries add column package_only boolean not null default false;
alter table public.runa_audio_entries add constraint runa_entry_package_only
  check (not package_only or (kind <> 'insight' and price_rappen = 0));
grant insert (package_only), update (package_only) on public.runa_audio_entries to authenticated;

create table public.runa_membership_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 90),
  description text not null default '' check (char_length(description) <= 900),
  price_rappen integer not null default 0 check (price_rappen between 0 and 999999),
  billing_period text not null check (billing_period in ('einmalig','monat','jahr')),
  listed boolean not null default false,
  revision integer not null default 1 check (revision > 0)
);
create unique index runa_membership_package_names on public.runa_membership_packages (lower(btrim(name)));

create table public.runa_membership_audio (
  package_id uuid not null references public.runa_membership_packages (id) on delete cascade,
  entry_id text not null references public.runa_audio_entries (id) on delete cascade,
  primary key (package_id, entry_id)
);
create index runa_membership_audio_entry on public.runa_membership_audio (entry_id);

create table public.runa_membership_assignments (
  package_id uuid not null references public.runa_membership_packages (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  primary key (package_id, user_id),
  check (expires_at is null or expires_at > starts_at)
);
create index runa_membership_assignments_user on public.runa_membership_assignments (user_id);

alter table public.runa_membership_packages enable row level security;
alter table public.runa_membership_audio enable row level security;
alter table public.runa_membership_assignments enable row level security;
revoke all on public.runa_membership_packages, public.runa_membership_audio, public.runa_membership_assignments from public, anon, authenticated;

grant select on public.runa_membership_packages, public.runa_membership_audio, public.runa_membership_assignments to authenticated;
grant insert (id, name, description, price_rappen, billing_period), update (name, description, price_rappen, billing_period, listed, revision)
  on public.runa_membership_packages to authenticated;
grant insert, delete on public.runa_membership_audio to authenticated;
grant update (revoked_at) on public.runa_membership_assignments to authenticated;

create policy runa_membership_assignment_read on public.runa_membership_assignments for select to authenticated
using ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.runa_community_access())));
create policy runa_membership_assignment_revoke on public.runa_membership_assignments for update to authenticated
using ((select public.is_admin()) and revoked_at is null)
with check ((select public.is_admin()) and revoked_at is not null);

create policy runa_membership_package_read on public.runa_membership_packages for select to authenticated
using ((select public.is_admin()) or ((select public.runa_community_access()) and (
  listed or exists (select 1 from public.runa_membership_assignments m where m.package_id = id and m.user_id = (select auth.uid()))
)));
create policy runa_membership_package_admin on public.runa_membership_packages for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy runa_membership_audio_read on public.runa_membership_audio for select to authenticated
using ((select public.is_admin()) or (
  exists (select 1 from public.runa_membership_packages p where p.id = package_id)
  and exists (
    select 1 from public.runa_audio_entries a
    where a.id = entry_id and a.visible and (a.release_at is null or a.release_at <= now())
  )
));
create policy runa_membership_audio_admin on public.runa_membership_audio for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()) and exists (
  select 1 from public.runa_audio_entries a where a.id = entry_id and a.kind <> 'insight' and a.lifecycle <> 'trash'
));

create function runa_member_access.assign_membership(p_package uuid, p_email text, p_expires_at timestamptz)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member_id uuid;
  member_email text := lower(btrim(p_email));
begin
  if auth.uid() is null or public.is_admin() is distinct from true
    or (p_expires_at is not null and p_expires_at <= now()) then return false; end if;

  perform 1 from public.runa_membership_packages where id = p_package and listed for share;
  if not found then return false; end if;

  select u.id into member_id from auth.users u join public.user_roles r on r.user_id = u.id
  where lower(u.email) = member_email and u.email_confirmed_at is not null
    and u.is_anonymous is false and r.role in ('member', 'admin', 'superadmin')
  order by u.id limit 1;
  if member_id is null then return false; end if;

  insert into public.runa_membership_assignments (package_id, user_id, email, expires_at)
  values (p_package, member_id, member_email, p_expires_at)
  on conflict (package_id, user_id) do update
    set email = excluded.email, starts_at = now(), expires_at = excluded.expires_at, revoked_at = null;
  return true;
end;
$function$;
revoke all on function runa_member_access.assign_membership(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function runa_member_access.assign_membership(uuid, text, timestamptz) to authenticated;

create function public.runa_assign_membership(p_package uuid, p_email text, p_expires_at timestamptz)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.assign_membership(p_package, p_email, p_expires_at);
$function$;
revoke all on function public.runa_assign_membership(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.runa_assign_membership(uuid, text, timestamptz) to authenticated;

create function public.runa_playable_audio(p_entry text default null)
returns table(entry_id text)
language sql stable security invoker
set search_path = ''
as $function$
  select audio.id from public.runa_audio_entries audio
  where (p_entry is null or audio.id = p_entry)
    and audio.visible and audio.lifecycle = 'active' and audio.uploaded_at is not null
    and (audio.release_at is null or audio.release_at <= now())
    and ((not audio.package_only and audio.price_rappen = 0) or (select public.is_admin())
      or exists (
        select 1 from public.runa_audio_entitlements manual
        where manual.entry_id = audio.id and manual.user_id = (select auth.uid())
      )
      or exists (
        select 1 from public.runa_membership_audio included
        join public.runa_membership_assignments assigned on assigned.package_id = included.package_id
        where included.entry_id = audio.id and assigned.user_id = (select auth.uid())
          and assigned.revoked_at is null and assigned.starts_at <= now()
          and (assigned.expires_at is null or assigned.expires_at > now())
      ));
$function$;
revoke all on function public.runa_playable_audio(text) from public, anon, authenticated;
grant execute on function public.runa_playable_audio(text) to authenticated;

create or replace function public.runa_duplicate_audio_entry(p_original text, p_revision integer, p_copy text)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  original public.runa_audio_entries%rowtype;
  audio_copy text;
  cover_copy text;
begin
  if public.is_admin() is distinct from true or p_copy is null
      or p_copy !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
      or p_copy = p_original then return false; end if;
  select * into original from public.runa_audio_entries
  where id = p_original and revision = p_revision and lifecycle <> 'trash'
  for share;
  if not found or (original.kind <> 'insight' and original.uploaded_at is null) then return false; end if;

  if original.audio_key is not null then
    audio_copy := 'audiothek/' || p_copy || '/' || split_part(original.audio_key, '/', 3);
    if not exists (select 1 from storage.objects where bucket_id = 'meditations' and name = audio_copy) then
      return false;
    end if;
  end if;
  if original.cover_key is not null then
    cover_copy := 'audiothek/' || p_copy || '/' || split_part(original.cover_key, '/', 3);
    if not exists (select 1 from storage.objects where bucket_id = 'meditations' and name = cover_copy) then
      return false;
    end if;
  end if;

  insert into public.runa_audio_entries (
    id, title, author, description, kind, source_url, widget_url, category_id,
    audio_key, cover_key, duration_seconds, price_rappen, package_only
  ) values (
    p_copy, left(original.title, 132) || ' (Kopie)', original.author, original.description,
    original.kind, original.source_url, original.widget_url, original.category_id,
    audio_copy, cover_copy, original.duration_seconds, original.price_rappen, original.package_only
  ) on conflict (id) do nothing;

  if not found then
    return exists (select 1 from public.runa_audio_entries
      where id = p_copy and kind = original.kind and audio_key is not distinct from audio_copy
        and cover_key is not distinct from cover_copy and widget_url is not distinct from original.widget_url);
  end if;

  if audio_copy is not null and not public.runa_confirm_audio_upload(p_copy, audio_copy) then
    raise exception 'Audio copy could not be confirmed';
  end if;
  insert into public.runa_membership_audio (package_id, entry_id)
  select package_id, p_copy from public.runa_membership_audio where entry_id = p_original;

  return true;
end;
$function$;

notify pgrst, 'reload schema';
