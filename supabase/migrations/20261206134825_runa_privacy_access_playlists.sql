create function runa_privacy_internal.access_playlists(p_case uuid, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  subject_id uuid;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select requester_user_id into subject_id
  from public.runa_privacy_cases
  where id = p_case and request_kind = 'access' and status in ('received', 'in_review')
    and identity_method is not null;
  if subject_id is null then
    raise exception using errcode = '22023', message = 'Verified open access request with linked account required';
  end if;

  if p_offset is null or p_offset < 0 or p_offset % 25 <> 0 then
    raise exception using errcode = '22023', message = 'Invalid playlists offset';
  end if;

  return (
    select coalesce(pg_catalog.jsonb_agg(
      pg_catalog.to_jsonb(item) - 'created_at' order by item.created_at desc, item.id
    ), '[]'::jsonb)
    from (
      select p.id, p.name, p.created_at,
        (p.created_at at time zone 'Europe/Zurich')::date as created_on,
        coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'entry_id', i.entry_id, 'title', e.title,
            'added_on', (i.added_at at time zone 'Europe/Zurich')::date
          ) order by i.added_at, i.entry_id)
          from public.runa_audio_playlist_items i
          left join public.runa_audio_entries e on e.id = i.entry_id
          where i.playlist_id = p.id
        ), '[]'::jsonb) as entries
      from (
        select id, name, created_at
        from public.runa_audio_playlists
        where user_id = subject_id
        order by created_at desc, id
        limit 25 offset p_offset
      ) p
    ) item
  );
end;
$function$;

revoke all on function runa_privacy_internal.access_playlists(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.access_playlists(uuid, integer) to authenticated;

create function public.runa_privacy_access_playlists(p_case uuid, p_offset integer default 0)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.access_playlists(p_case, p_offset);
$function$;

revoke all on function public.runa_privacy_access_playlists(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_privacy_access_playlists(uuid, integer) to authenticated;
