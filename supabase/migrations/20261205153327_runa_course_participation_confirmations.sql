create table public.runa_course_participation_confirmations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_publications(slug),
  course_version integer not null check (course_version>0),
  course_title text not null,
  participant_name text not null check (char_length(participant_name) between 1 and 320),
  is_workbook boolean not null,
  lesson_count integer not null check (lesson_count>0),
  issued_at timestamptz not null default now(),
  unique(user_id,slug,course_version)
);
create index runa_participation_confirmations_owner_date
  on public.runa_course_participation_confirmations(user_id,issued_at desc,id desc);
alter table public.runa_course_participation_confirmations enable row level security;
revoke all on public.runa_course_participation_confirmations from public, anon, authenticated;
grant select on public.runa_course_participation_confirmations to authenticated;
create policy runa_participation_confirmations_own on public.runa_course_participation_confirmations
  for select to authenticated using (user_id=(select auth.uid()) and (select public.runa_community_access()));

-- The member confirms the profile name shown in the UI. The database derives every document field.
create function runa_member_access.issue_course_participation(p_slug text,p_version integer,p_expected_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  caller uuid := auth.uid();
  confirmation_id uuid;
begin
  if caller is null or p_version is null or p_version<1
     or p_expected_name is null or char_length(p_expected_name) not between 1 and 320
     or public.runa_community_access() is distinct from true then return null; end if;

  select c.id into confirmation_id from public.runa_course_participation_confirmations c
    where c.user_id=caller and c.slug=p_slug and c.course_version=p_version;
  if found then return confirmation_id; end if;

  with publication as (
    select p.slug,p.version,p.title,p.is_workbook,p.curriculum
    from public.runa_course_publications p
    where p.slug=p_slug and p.visible and p.version=p_version and p.curriculum is not null
      and runa_member_access.can_read_course(p_slug) is true
  ), lessons as (
    select lesson.value->>'id' as id, p.curriculum
    from publication p
    cross join lateral jsonb_array_elements(p.curriculum) chapter
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(chapter.value->'lessons')='array' then chapter.value->'lessons' else '[]'::jsonb end
    ) lesson
  ), verified as (
    select count(*)::int as lesson_count
    from lessons
    left join public.runa_course_lesson_progress progress
      on progress.user_id=caller and progress.slug=p_slug and progress.lesson_id::text=lessons.id
      and progress.content_hash=public.runa_course_lesson_hash(lessons.curriculum,progress.lesson_id)
    having count(*)>0 and count(distinct lessons.id)=count(*) and count(progress.lesson_id)=count(*)
  ), participant as (
    select concat_ws(' ',nullif(btrim(profile.first_name),''),nullif(btrim(profile.last_name),'')) as name
    from public.profiles profile where profile.id=caller
  )
  insert into public.runa_course_participation_confirmations (user_id,slug,course_version,course_title,participant_name,is_workbook,lesson_count)
  select caller,p.slug,p.version,p.title,n.name,p.is_workbook,v.lesson_count
  from publication p cross join verified v cross join participant n
  where n.name=p_expected_name
  on conflict (user_id,slug,course_version) do nothing
  returning id into confirmation_id;

  if confirmation_id is null then
    select c.id into confirmation_id from public.runa_course_participation_confirmations c
      where c.user_id=caller and c.slug=p_slug and c.course_version=p_version;
  end if;
  return confirmation_id;
end;
$function$;
revoke all on function runa_member_access.issue_course_participation(text,integer,text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.issue_course_participation(text,integer,text) to authenticated;

create function public.runa_issue_course_participation(p_slug text,p_version integer,p_expected_name text)
returns uuid
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.issue_course_participation(p_slug,p_version,p_expected_name);
$function$;
revoke all on function public.runa_issue_course_participation(text,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.runa_issue_course_participation(text,integer,text) to authenticated;

notify pgrst, 'reload schema';
