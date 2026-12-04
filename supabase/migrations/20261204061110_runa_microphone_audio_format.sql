alter table public.runa_audio_entries
  drop constraint runa_audio_entry_file,
  add constraint runa_audio_entry_file check (
    (kind = 'insight' and widget_url is not null and audio_key is null and uploaded_at is null and price_rappen = 0)
    or (kind in ('mp3', 'wav', 'm4a', 'webm') and widget_url is null and source_url is null and audio_key is not null
      and audio_key ~ ('^audiothek/' || id || '/[a-f0-9]{64}[.]' || kind || '$')
      and (not visible or uploaded_at is not null))
  );

create or replace function public.runa_replace_audio_asset(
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
  elsif p_kind in ('mp3', 'wav', 'm4a', 'webm') and p_duration_seconds between 1 and 43200 then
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

notify pgrst, 'reload schema';
