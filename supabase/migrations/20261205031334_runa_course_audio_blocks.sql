create function runa_member_access.course_audio_block_ids(p_curriculum jsonb)
returns table(entry_id text)
language sql immutable strict security invoker set search_path=''
as $function$
  select distinct block.value->>'audioId'
  from jsonb_path_query(p_curriculum, '$[*].lessons[*].blocks[*] ? (@.kind == "audio")') block(value);
$function$;
revoke all on function runa_member_access.course_audio_block_ids(jsonb) from public, anon, authenticated;
grant execute on function runa_member_access.course_audio_block_ids(jsonb) to authenticated;

create function runa_member_access.check_course_audio_blocks()
returns trigger
language plpgsql security invoker set search_path=''
as $function$
declare
  audio_id text;
begin
  for audio_id in select a.entry_id from runa_member_access.course_audio_block_ids(new.curriculum) a order by a.entry_id
  loop
    -- Coordinate writes with the existing permanent-delete flow.
    perform 1 from public.runa_audio_entries a where a.id=audio_id for key share;
    if not found then
      raise foreign_key_violation using message='A course meditation reference is missing';
    end if;
  end loop;
  return new;
end;
$function$;
revoke all on function runa_member_access.check_course_audio_blocks() from public, anon, authenticated;

create trigger runa_check_course_draft_audio_blocks
  before insert or update of curriculum on public.runa_course_drafts
  for each row execute function runa_member_access.check_course_audio_blocks();

create trigger runa_check_course_publication_audio_blocks
  before insert or update of curriculum on public.runa_course_publications
  for each row execute function runa_member_access.check_course_audio_blocks();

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
        or exists(select 1 from runa_member_access.course_audio_block_ids(c.curriculum) a where a.entry_id=p_id)
      union all
      select 1 from public.runa_course_publications c
      where runa_member_access.audio_url_referenced(p_id,c.body||coalesce(c.curriculum::text,''))
        or exists(select 1 from runa_member_access.course_audio_block_ids(c.curriculum) a where a.entry_id=p_id)
      union all
      select 1 from public.runa_course_draft_versions c
      where runa_member_access.audio_url_referenced(p_id,c.body||coalesce(c.curriculum::text,''))
        or exists(select 1 from runa_member_access.course_audio_block_ids(c.curriculum) a where a.entry_id=p_id)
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
