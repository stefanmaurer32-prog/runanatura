create table public.runa_audio_entries (
  id text primary key check (
    id in ('waldspaziergang-schweizerdeutsch', 'achtsamkeit-auf-schweizerdeutsch')
    or id ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
  ),
  kind text not null,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  author text not null default '' check (char_length(author) <= 100),
  description text not null default '' check (char_length(description) <= 700),
  source_url text check (char_length(source_url) <= 1600 and source_url ~ '^https://(www\.)?insighttimer\.com/'),
  widget_url text check (char_length(widget_url) <= 1800 and widget_url ~ '^https://widgets\.insighttimer\.com/(track|playlist|publisher|course|retreat)/'),
  audio_key text unique,
  uploaded_at timestamptz,
  visible boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  check (
    (kind = 'insight' and widget_url is not null and audio_key is null and uploaded_at is null)
    or (kind = 'mp3' and widget_url is null and source_url is null and audio_key is not null
        and audio_key ~ ('^audiothek/' || id || '/[a-f0-9]{64}\.mp3$') and (not visible or uploaded_at is not null))
  ),
  check (not visible or widget_url is null or widget_url not like 'https://widgets.insighttimer.com/track/%' or source_url is not null)
);

alter table public.runa_audio_entries enable row level security;
revoke all on public.runa_audio_entries from public, anon, authenticated;
grant select on public.runa_audio_entries to authenticated;
grant insert (id, kind, title, author, description, source_url, widget_url, audio_key) on public.runa_audio_entries to authenticated;
grant update (title, author, description, source_url, uploaded_at, visible, revision) on public.runa_audio_entries to authenticated;

create policy runa_audio_read on public.runa_audio_entries for select to authenticated
  using ((select public.is_admin()) or (visible and (select public.runa_community_access())));
create policy runa_audio_create on public.runa_audio_entries for insert to authenticated
  with check ((select public.is_admin()) and not visible and uploaded_at is null);
create policy runa_audio_edit on public.runa_audio_entries for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()) and (
    not visible or kind <> 'mp3' or exists (
      select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = runa_audio_entries.audio_key
    )
  ));

create function public.runa_confirm_audio_upload(p_id text, p_key text)
returns boolean
language plpgsql security invoker
set search_path = ''
as $$
declare
  affected integer;
begin
  if public.is_admin() is distinct from true then return false; end if;
  update public.runa_audio_entries a set uploaded_at = coalesce(a.uploaded_at, now())
  where a.id = p_id and a.kind = 'mp3' and a.audio_key = p_key and exists (
    select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = a.audio_key
  );
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.runa_confirm_audio_upload(text, text) from public, anon, authenticated;
grant execute on function public.runa_confirm_audio_upload(text, text) to authenticated;

insert into public.runa_audio_entries (id, kind, title, author, description, source_url, widget_url, visible) values
  ('achtsamkeit-auf-schweizerdeutsch', 'insight', 'Achtsamkeit auf Schweizerdeutsch', 'Insight Timer Deutsch',
   'Eine Playlist mit geführten Meditationen im Schweizer Dialekt.',
   'https://insighttimer.com/playlists/a3ElqiRfDtyqHC7QpOQo',
   'https://widgets.insighttimer.com/playlist/a3ElqiRfDtyqHC7QpOQo?created_at=1796311608&track-event=false', true),
  ('waldspaziergang-schweizerdeutsch', 'insight', 'Waldspaziergang (auf Schweizerdeutsch)', 'Andrea - Qihappy',
   'Geführte Meditation mit einem gedanklichen Spaziergang durch den Wald.',
   'https://insighttimer.com/de/qihappy/gefuehrte-meditation/waldspaziergang-in-schweizerdeutsch',
   'https://widgets.insighttimer.com/track/waldspaziergang-in-schweizerdeutsch?created_at=1796313198&track-event=false', true);
