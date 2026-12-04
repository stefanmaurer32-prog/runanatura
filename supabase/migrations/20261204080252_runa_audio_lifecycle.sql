alter table public.runa_audio_entries
  add column lifecycle text not null default 'active'
    check (lifecycle in ('active', 'archived', 'trash')),
  add constraint runa_audio_unpublished_if_inactive
    check (lifecycle = 'active' or (not visible and release_at is null));

grant update (lifecycle) on public.runa_audio_entries to authenticated;
grant insert (cover_key, price_rappen) on public.runa_audio_entries to authenticated;

alter policy runa_audio_read on public.runa_audio_entries using (
  (select public.is_admin())
  or (lifecycle = 'active' and visible and (release_at is null or release_at <= now())
    and (select public.runa_community_access()))
);

alter policy runa_audio_create on public.runa_audio_entries with check (
  (select public.is_admin()) and not visible and uploaded_at is null and lifecycle = 'active'
  and (cover_key is null or exists (
    select 1 from storage.objects s where s.bucket_id = 'meditations' and s.name = runa_audio_entries.cover_key
  ))
);

create function public.runa_duplicate_audio_entry(p_original text, p_revision integer, p_copy text)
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
    audio_key, cover_key, duration_seconds, price_rappen
  ) values (
    p_copy, left(original.title, 132) || ' (Kopie)', original.author, original.description,
    original.kind, original.source_url, original.widget_url, original.category_id,
    audio_copy, cover_copy, original.duration_seconds, original.price_rappen
  ) on conflict (id) do nothing;

  if not found then
    return exists (select 1 from public.runa_audio_entries
      where id = p_copy and kind = original.kind and audio_key is not distinct from audio_copy
        and cover_key is not distinct from cover_copy and widget_url is not distinct from original.widget_url);
  end if;

  if audio_copy is not null and not public.runa_confirm_audio_upload(p_copy, audio_copy) then
    raise exception 'Audio copy could not be confirmed';
  end if;
  return true;
end;
$function$;
revoke all on function public.runa_duplicate_audio_entry(text, integer, text) from public, anon, authenticated;
grant execute on function public.runa_duplicate_audio_entry(text, integer, text) to authenticated;

notify pgrst, 'reload schema';
