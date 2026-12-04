create table public.runa_audio_purge_log (
  entry_id text primary key,
  title text not null,
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  cleaned_at timestamptz,
  file_count integer not null check (file_count >= 0),
  bytes bigint not null check (bytes >= 0)
);
alter table public.runa_audio_purge_log enable row level security;
revoke all on public.runa_audio_purge_log from public, anon, authenticated;
grant select on public.runa_audio_purge_log to authenticated;
create policy runa_audio_purge_admin_read on public.runa_audio_purge_log for select to authenticated
using ((select public.is_admin()));
create index runa_audio_purge_recent on public.runa_audio_purge_log(requested_at desc);
create index runa_audio_purge_pending on public.runa_audio_purge_log(requested_at)
where cleaned_at is null;

-- Serialize writes to an entry's file prefix with registering its deletion.
create function runa_member_access.audio_path_available(p_id text)
returns boolean
language plpgsql security definer set search_path=''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true
    or p_id is null or p_id !~ '^[a-z0-9][a-z0-9-]{0,79}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('runa.audio.purge/'||p_id,0));
  return not exists(select 1 from public.runa_audio_purge_log l where l.entry_id=p_id);
end;
$function$;
revoke all on function runa_member_access.audio_path_available(text) from public, anon, authenticated;
grant execute on function runa_member_access.audio_path_available(text) to authenticated;

create policy runa_audio_purged_id on public.runa_audio_entries as restrictive for insert to authenticated
with check (runa_member_access.audio_path_available(id));
create policy runa_audio_purged_storage_insert on storage.objects as restrictive for insert to authenticated
with check (case when bucket_id='meditations' and split_part(name,'/',1)='audiothek'
  then runa_member_access.audio_path_available(split_part(name,'/',2)) else true end);
create policy runa_audio_purged_storage_update on storage.objects as restrictive for update to authenticated
using (true)
with check (case when bucket_id='meditations' and split_part(name,'/',1)='audiothek'
  then runa_member_access.audio_path_available(split_part(name,'/',2)) else true end);

create function runa_member_access.guard_audio_order_insert()
returns trigger
language plpgsql set search_path=''
as $function$
begin
  if new.item_kind='audio' then
    perform 1 from public.runa_audio_entries a where a.id=new.item_id and a.lifecycle='active' for key share;
    if not found then raise foreign_key_violation using message='Audio offer is unavailable'; end if;
  end if;
  return new;
end;
$function$;
revoke all on function runa_member_access.guard_audio_order_insert() from public, anon, authenticated;
create trigger runa_audio_order_entry_check before insert on public.runa_digital_orders
for each row execute function runa_member_access.guard_audio_order_insert();
create index runa_audio_order_dependencies on public.runa_digital_orders(item_id)
where item_kind='audio' and state<>'cancelled';

create function runa_member_access.audio_purge_files(p_id text)
returns table (name text, bytes bigint)
language sql stable set search_path=''
as $function$
  select o.name,case when o.metadata->>'size' ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint else 0 end
  from storage.objects o where o.bucket_id='meditations'
    and starts_with(o.name,'audiothek/'||p_id||'/')
    and o.name ~ '/([a-f0-9]{64}[.](mp3|wav|m4a|webm)|cover-[a-f0-9]{64}[.](jpg|png|webp))$'
    and split_part(o.name,'/',4)=''
    and char_length(o.name)=char_length('audiothek/'||p_id||'/'||split_part(o.name,'/',3))
$function$;
revoke all on function runa_member_access.audio_purge_files(text) from public, anon, authenticated;
grant execute on function runa_member_access.audio_purge_files(text) to authenticated;

create function runa_member_access.audio_url_referenced(p_id text,p_text text)
returns boolean
language sql immutable strict set search_path=''
as $function$
  select p_text ~ ('(?:audiothek/|/admin/audio/|#audio-)'||p_id||'([^a-z0-9-]|$)')
$function$;
revoke all on function runa_member_access.audio_url_referenced(text,text) from public, anon, authenticated;

create function runa_member_access.audio_purge_dependencies(p_id text)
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
    case when exists(select 1 from public.runa_meditation_scripts s where runa_member_access.audio_url_referenced(p_id,s.body)) then 'scripts' end
  ],null)
$function$;
revoke all on function runa_member_access.audio_purge_dependencies(text) from public, anon, authenticated;

create function runa_member_access.audio_trash_preview(p_offset integer)
returns table (entry_id text,title text,revision integer,file_count integer,bytes bigint,blockers text[])
language sql stable security definer set search_path=''
as $function$
  select a.id,a.title,a.revision,f.file_count,f.bytes,runa_member_access.audio_purge_dependencies(a.id)
  from (
    select e.id,e.title,e.revision,e.created_at from public.runa_audio_entries e
    where auth.uid() is not null and (select public.is_admin()) and e.lifecycle='trash'
    order by e.created_at desc,e.id limit 31 offset greatest(0,p_offset)
  ) a
  cross join lateral (
    select count(*)::integer as file_count,coalesce(sum(o.bytes),0)::bigint as bytes
    from runa_member_access.audio_purge_files(a.id) o
  ) f
  order by a.created_at desc,a.id
$function$;
revoke all on function runa_member_access.audio_trash_preview(integer) from public, anon, authenticated;
grant execute on function runa_member_access.audio_trash_preview(integer) to authenticated;

create function public.runa_audio_trash_preview(p_offset integer)
returns table (entry_id text,title text,revision integer,file_count integer,bytes bigint,blockers text[])
language sql stable set search_path=''
as $function$
  select * from runa_member_access.audio_trash_preview(p_offset)
$function$;
revoke all on function public.runa_audio_trash_preview(integer) from public, anon, authenticated;
grant execute on function public.runa_audio_trash_preview(integer) to authenticated;

create function runa_member_access.queue_audio_purge(p_targets jsonb,p_confirmation text)
returns table (entry_id text,status text)
language plpgsql security definer set search_path='' set lock_timeout='2s'
as $function$
declare
  target record;
  original public.runa_audio_entries%rowtype;
  files record;
begin
  if auth.uid() is null or public.is_admin() is distinct from true
    or p_confirmation is distinct from 'LÖSCHEN'
    or jsonb_typeof(p_targets) is distinct from 'array' then return; end if;
  if jsonb_array_length(p_targets) not between 1 and 30 then return; end if;

  -- These content links are stored in text/JSON rather than foreign keys.
  lock table public.runa_compass_drafts,public.runa_compass_publications,
    public.runa_course_drafts,public.runa_course_publications,public.runa_meditation_scripts in share mode nowait;
  for target in select distinct on (t.id) t.id,t.revision from jsonb_to_recordset(p_targets) as t(id text,revision integer)
    order by t.id,t.revision desc
  loop
    entry_id:=target.id;
    status:='changed';
    if runa_member_access.audio_path_available(target.id) then
      select a.* into original from public.runa_audio_entries a
      where a.id=target.id and a.lifecycle='trash' and a.revision=target.revision for update;
      if found then
        if cardinality(runa_member_access.audio_purge_dependencies(target.id))>0 then
          status:='blocked';
        else
          select count(*)::integer as file_count,coalesce(sum(o.bytes),0)::bigint as bytes
          into files from runa_member_access.audio_purge_files(target.id) o;
          insert into public.runa_audio_purge_log(entry_id,title,requested_by,file_count,bytes,cleaned_at)
          values(target.id,original.title,auth.uid(),files.file_count,files.bytes,case when files.file_count=0 then now() end);
          delete from public.runa_audio_entries a where a.id=target.id;
          status:=case when files.file_count=0 then 'done' else 'queued' end;
        end if;
      end if;
    elsif exists(select 1 from public.runa_audio_purge_log l where l.entry_id=target.id and l.cleaned_at is null) then
      status:='queued';
    end if;
    return next;
  end loop;
end;
$function$;
revoke all on function runa_member_access.queue_audio_purge(jsonb,text) from public, anon, authenticated;
grant execute on function runa_member_access.queue_audio_purge(jsonb,text) to authenticated;

create function public.runa_queue_audio_purge(p_targets jsonb,p_confirmation text)
returns table (entry_id text,status text)
language sql set search_path=''
as $function$
  select * from runa_member_access.queue_audio_purge(p_targets,p_confirmation)
$function$;
revoke all on function public.runa_queue_audio_purge(jsonb,text) from public, anon, authenticated;
grant execute on function public.runa_queue_audio_purge(jsonb,text) to authenticated;

create function public.runa_audio_purge_pending_files(p_ids text[])
returns table(entry_id text,name text)
language sql stable set search_path=''
as $function$
  select l.entry_id,o.name from public.runa_audio_purge_log l
  cross join lateral runa_member_access.audio_purge_files(l.entry_id) o
  where (select public.is_admin()) and l.entry_id=any(p_ids) and l.cleaned_at is null
  order by l.entry_id,o.name limit 200
$function$;
revoke all on function public.runa_audio_purge_pending_files(text[]) from public, anon, authenticated;
grant execute on function public.runa_audio_purge_pending_files(text[]) to authenticated;

create function runa_member_access.finish_audio_purge(p_ids text[])
returns integer
language plpgsql security definer set search_path=''
as $function$
declare
  remaining integer;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then return 0; end if;
  update public.runa_audio_purge_log l set cleaned_at=now()
  where l.entry_id=any(p_ids) and l.cleaned_at is null
    and not exists(select 1 from runa_member_access.audio_purge_files(l.entry_id));
  select count(*)::integer into remaining from public.runa_audio_purge_log l
  where l.entry_id=any(p_ids) and l.cleaned_at is null;
  return remaining;
end;
$function$;
revoke all on function runa_member_access.finish_audio_purge(text[]) from public, anon, authenticated;
grant execute on function runa_member_access.finish_audio_purge(text[]) to authenticated;

create function public.runa_finish_audio_purge(p_ids text[])
returns integer
language sql set search_path=''
as $function$
  select runa_member_access.finish_audio_purge(p_ids)
$function$;
revoke all on function public.runa_finish_audio_purge(text[]) from public, anon, authenticated;
grant execute on function public.runa_finish_audio_purge(text[]) to authenticated;

notify pgrst,'reload schema';
