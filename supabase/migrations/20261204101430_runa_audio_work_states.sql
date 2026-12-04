create table public.runa_audio_work_states (
  id uuid primary key,
  entry_id text not null references public.runa_audio_entries(id) on delete restrict,
  source_version text not null check (source_version ~ '^[a-f0-9]{64}[.](mp3|wav|m4a|webm)$'),
  name text not null check (char_length(btrim(name)) between 1 and 90),
  clip_start numeric not null check (clip_start>=0 and clip_start<1800),
  clip_end numeric check (clip_end>clip_start and clip_end<=1800),
  fade_in numeric not null check (fade_in between 0 and 10),
  fade_out numeric not null check (fade_out between 0 and 10),
  preset text not null check (preset in ('voice','ambient')),
  source_level_db integer not null check (source_level_db between -12 and 6),
  music_level integer not null check (music_level between 0 and 35),
  ducking_db integer not null check (ducking_db in (0,6,10,15)),
  music_track_id uuid references public.runa_sound_tracks(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (fade_in+fade_out<=coalesce(clip_end,1800)-clip_start+0.000001)
);
create index runa_audio_work_states_entry on public.runa_audio_work_states(entry_id,created_at desc,id);
create index runa_audio_work_states_track on public.runa_audio_work_states(music_track_id)
where music_track_id is not null;
alter table public.runa_audio_work_states enable row level security;
revoke all on public.runa_audio_work_states from public,anon,authenticated;
grant select,delete on public.runa_audio_work_states to authenticated;
grant insert(id,entry_id,source_version,name,clip_start,clip_end,fade_in,fade_out,
  preset,source_level_db,music_level,ducking_db,music_track_id) on public.runa_audio_work_states to authenticated;

create policy runa_audio_work_read on public.runa_audio_work_states for select to authenticated
using ((select public.is_admin()));
create policy runa_audio_work_insert on public.runa_audio_work_states for insert to authenticated
with check ((select public.is_admin()) and exists (
  select 1 from public.runa_audio_entries e where e.id=runa_audio_work_states.entry_id
    and e.lifecycle='active' and e.uploaded_at is not null
    and split_part(e.audio_key,'/',3)=runa_audio_work_states.source_version
    and (runa_audio_work_states.music_track_id is null or e.sound_track_id is null)
    and coalesce(e.duration_seconds,1800)<=1800
    and coalesce(runa_audio_work_states.clip_end,e.duration_seconds,1800)<=coalesce(e.duration_seconds,1800)
    and coalesce(runa_audio_work_states.clip_end,e.duration_seconds,1800)>runa_audio_work_states.clip_start
    and coalesce(runa_audio_work_states.clip_end,e.duration_seconds,1800)-runa_audio_work_states.clip_start
      >= runa_audio_work_states.fade_in+runa_audio_work_states.fade_out-0.000001
) and (music_track_id is null or exists (
  select 1 from public.runa_sound_tracks s where s.id=runa_audio_work_states.music_track_id
    and s.stored and s.reviewed and not s.archived
)));
create policy runa_audio_work_delete on public.runa_audio_work_states for delete to authenticated
using ((select public.is_admin()));

create or replace function runa_member_access.audio_purge_dependencies(p_id text)
returns text[]
language sql stable set search_path=''
as $function$
  select array_remove(array[
    case when exists(select 1 from public.runa_audio_playlist_items p where p.entry_id=p_id) then 'playlists' end,
    case when exists(select 1 from public.runa_audio_entitlements e where e.entry_id=p_id) then 'access' end,
    case when exists(select 1 from public.runa_membership_audio p where p.entry_id=p_id) then 'packages' end,
    case when exists(select 1 from public.runa_digital_orders o where o.item_kind='audio' and o.item_id=p_id and o.state<>'cancelled') then 'orders' end,
    case when exists(
      select 1 from public.runa_course_drafts c
      where runa_member_access.audio_url_referenced(p_id,c.body||coalesce(c.curriculum::text,''))
      union all
      select 1 from public.runa_course_publications c
      where runa_member_access.audio_url_referenced(p_id,c.body||coalesce(c.curriculum::text,''))
    ) then 'courses' end,
    case when exists(
      select 1 from public.runa_compass_drafts c
      where c.definition @> jsonb_build_object('recommendations',jsonb_build_array(jsonb_build_object('kind','audio','reference',p_id)))
      union all
      select 1 from public.runa_compass_publications c
      where c.definition @> jsonb_build_object('recommendations',jsonb_build_array(jsonb_build_object('kind','audio','reference',p_id)))
    ) then 'compass' end,
    case when exists(select 1 from public.runa_meditation_scripts s where runa_member_access.audio_url_referenced(p_id,s.body)) then 'scripts' end,
    case when exists(select 1 from public.runa_audio_work_states w where w.entry_id=p_id) then 'studio' end
  ],null)
$function$;

notify pgrst,'reload schema';
