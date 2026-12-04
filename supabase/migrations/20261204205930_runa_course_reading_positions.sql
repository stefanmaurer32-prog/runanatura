create table public.runa_course_reading_positions (
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_publications(slug) on delete cascade,
  lesson_id uuid not null,
  opened_at timestamptz not null,
  primary key (user_id,slug)
);

create index runa_course_reading_positions_slug on public.runa_course_reading_positions(slug);

alter table public.runa_course_reading_positions enable row level security;
revoke all on public.runa_course_reading_positions from public, anon, authenticated;
grant select on public.runa_course_reading_positions to authenticated;
create policy runa_course_reading_positions_read on public.runa_course_reading_positions
  for select to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));

create function runa_member_access.record_course_opening(p_slug text,p_lesson uuid,p_version integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member_id uuid := auth.uid();
  opened timestamptz := statement_timestamp();
begin
  if member_id is null or p_lesson is null or p_version is null or p_version < 1
    or runa_member_access.can_read_course(p_slug) is distinct from true then
    return false;
  end if;
  if not exists (
    select 1 from public.runa_course_publications p
    where p.slug=p_slug and p.visible and p.version=p_version
      and public.runa_course_lesson_hash(p.curriculum,p_lesson) is not null
  ) then return false; end if;

  insert into public.runa_course_reading_positions as position (user_id,slug,lesson_id,opened_at)
  values (member_id,p_slug,p_lesson,opened)
  on conflict (user_id,slug) do update set lesson_id=excluded.lesson_id,opened_at=excluded.opened_at
    where position.opened_at <= excluded.opened_at;
  return true;
end;
$function$;
revoke all on function runa_member_access.record_course_opening(text,uuid,integer) from public, anon, authenticated;
grant execute on function runa_member_access.record_course_opening(text,uuid,integer) to authenticated;

create function public.runa_record_course_opening(p_slug text,p_lesson uuid,p_version integer)
returns boolean language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.record_course_opening(p_slug,p_lesson,p_version);
$function$;
revoke all on function public.runa_record_course_opening(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.runa_record_course_opening(text,uuid,integer) to authenticated;

notify pgrst, 'reload schema';
