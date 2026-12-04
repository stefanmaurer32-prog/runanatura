create table public.runa_sound_tracks (
  id uuid primary key,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  artist text not null default '' check (char_length(artist)<=140),
  category text not null check (char_length(btrim(category)) between 1 and 90),
  origin text not null check (origin in ('own','import')),
  license text not null default '' check (char_length(license)<=120),
  source_url text check (source_url ~ '^https://' and char_length(source_url)<=900),
  proof text not null default '' check (char_length(proof)<=3000),
  commercial boolean not null default false,
  derivatives boolean not null default false,
  paid boolean not null default false,
  attribution_required boolean not null default false,
  credit text not null default '' check (char_length(credit)<=420),
  reviewed boolean not null default false,
  archived boolean not null default false,
  format text not null check (format in ('mp3','wav','m4a','ogg','flac')),
  object_key text unique not null check (object_key ~ ('^klangbibliothek/'||id||'/[a-f0-9]{64}[.]'||format||'$')),
  duration_seconds integer not null check (duration_seconds between 1 and 43200),
  size_bytes integer not null check (size_bytes between 1 and 41943040),
  stored boolean not null default false,
  revision integer not null default 1 check (revision>0),
  created_at timestamptz not null default now(),
  check (not reviewed or (
    stored and commercial and derivatives and char_length(btrim(license))>0 and char_length(btrim(proof))>0
    and (origin='own' or source_url is not null) and (not attribution_required or char_length(btrim(credit))>0)
  ))
);
alter table public.runa_sound_tracks enable row level security;
revoke all on public.runa_sound_tracks from public,anon,authenticated;
grant select on public.runa_sound_tracks to authenticated;
grant select (id,reviewed,stored,paid) on public.runa_sound_tracks to service_role;
grant insert(id,title,artist,category,origin,license,source_url,proof,commercial,derivatives,paid,attribution_required,credit,
  format,object_key,duration_seconds,size_bytes) on public.runa_sound_tracks to authenticated;
grant update(title,artist,category,origin,license,source_url,proof,commercial,derivatives,paid,attribution_required,credit,
  reviewed,archived,stored,revision) on public.runa_sound_tracks to authenticated;
create policy runa_sound_read on public.runa_sound_tracks for select to authenticated using ((select public.is_admin()));
create policy runa_sound_insert on public.runa_sound_tracks for insert to authenticated
with check ((select public.is_admin()) and not stored and not reviewed);
create policy runa_sound_edit on public.runa_sound_tracks for update to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()) and (not stored or exists (
  select 1 from storage.objects o where o.bucket_id='meditations' and o.name=runa_sound_tracks.object_key
)));

alter table public.runa_audio_entries add column sound_track_id uuid references public.runa_sound_tracks(id) on delete restrict;
alter table public.runa_audio_entries add constraint runa_sound_for_recording check (sound_track_id is null or kind<>'insight');
grant insert(sound_track_id) on public.runa_audio_entries to authenticated;
create index runa_audio_sound_track on public.runa_audio_entries(sound_track_id) where sound_track_id is not null;

create function runa_member_access.sound_release_allowed(p_track uuid,p_paid boolean)
returns boolean
language sql stable security definer set search_path=''
as $function$
  select p_track is null or exists(
    select 1 from public.runa_sound_tracks track where track.id=p_track and track.reviewed and track.stored
      and (not p_paid or track.paid)
  );
$function$;
revoke all on function runa_member_access.sound_release_allowed(uuid,boolean) from public,anon,authenticated;
grant execute on function runa_member_access.sound_release_allowed(uuid,boolean) to authenticated;

alter policy runa_audio_read on public.runa_audio_entries using (
  (select public.is_admin())
  or (visible and lifecycle='active' and (release_at is null or release_at<=now())
    and (select public.runa_community_access())
    and runa_member_access.sound_release_allowed(sound_track_id,price_rappen>0 or package_only))
);
alter policy runa_audio_edit on public.runa_audio_entries with check (
  (select public.is_admin())
  and (not visible or runa_member_access.sound_release_allowed(sound_track_id,price_rappen>0 or package_only))
  and (not visible or kind='insight' or exists (
    select 1 from storage.objects s where s.bucket_id='meditations' and s.name=runa_audio_entries.audio_key
  ))
  and (cover_key is null or exists (
    select 1 from storage.objects s where s.bucket_id='meditations' and s.name=runa_audio_entries.cover_key
  ))
);

create function runa_member_access.sound_credits(p_track uuid)
returns table(credit text,source_url text,license text)
language sql stable security definer set search_path=''
as $function$
  select s.credit,s.source_url,s.license from public.runa_sound_tracks s
  where s.id=p_track and s.reviewed and s.credit<>''
    and (select public.runa_community_access())
    and exists(select 1 from public.runa_audio_entries a
      where a.sound_track_id=s.id and a.visible and a.lifecycle='active'
        and (a.release_at is null or a.release_at<=now()) and (a.price_rappen=0 and not a.package_only or s.paid))
$function$;
revoke all on function runa_member_access.sound_credits(uuid) from public,anon,authenticated;
grant execute on function runa_member_access.sound_credits(uuid) to authenticated;

create function public.runa_audio_sound_credits()
returns table(entry_id text,credit text,source_url text,license text)
language sql stable security invoker set search_path=''
as $function$
  select a.id,c.credit,c.source_url,c.license from public.runa_audio_entries a
  cross join lateral runa_member_access.sound_credits(a.sound_track_id) c
  where a.visible and a.lifecycle='active' and (a.release_at is null or a.release_at<=now());
$function$;
revoke all on function public.runa_audio_sound_credits() from public,anon,authenticated;
grant execute on function public.runa_audio_sound_credits() to authenticated;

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
    audio_key, cover_key, duration_seconds, price_rappen, package_only, sound_track_id
  ) values (
    p_copy, left(original.title, 132) || ' (Kopie)', original.author, original.description,
    original.kind, original.source_url, original.widget_url, original.category_id,
    audio_copy, cover_copy, original.duration_seconds, original.price_rappen, original.package_only, original.sound_track_id
  ) on conflict (id) do nothing;

  if not found then
    return exists (select 1 from public.runa_audio_entries
      where id = p_copy and kind = original.kind and audio_key is not distinct from audio_copy
        and cover_key is not distinct from cover_copy and widget_url is not distinct from original.widget_url
        and sound_track_id is not distinct from original.sound_track_id);
  end if;

  if audio_copy is not null and not public.runa_confirm_audio_upload(p_copy, audio_copy) then
    raise exception 'Audio copy could not be confirmed';
  end if;
  insert into public.runa_membership_audio (package_id, entry_id)
  select package_id, p_copy from public.runa_membership_audio where entry_id = p_original;

  return true;
end;
$function$;


create or replace function runa_member_access.digital_offer(p_kind text,p_item text)
returns table(item_title text,price_rappen integer,billing_period text)
language sql stable security definer
set search_path = ''
as $function$
  select a.title,a.price_rappen,null::text from public.runa_audio_entries a
  where p_kind='audio' and a.id=p_item and a.kind<>'insight' and a.visible and a.lifecycle='active'
    and a.uploaded_at is not null and (a.release_at is null or a.release_at<=now())
    and not a.package_only and a.price_rappen>0
    and runa_member_access.sound_release_allowed(a.sound_track_id,true) and (select public.runa_community_access())
  union all
  select p.title,r.price_rappen,null::text from public.runa_course_publications p
  join public.runa_course_access_settings r on r.slug=p.slug
  where p_kind='course' and p.slug=p_item and p.visible and not r.package_only
    and r.price_rappen>0 and (select public.runa_community_access())
  union all
  select p.name,p.price_rappen,p.billing_period from public.runa_membership_packages p
  where p_kind='package' and p.id::text=p_item and p.listed and p.price_rappen>0
    and (select public.runa_community_access());
$function$;

notify pgrst, 'reload schema';
