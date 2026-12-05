create table public.runa_course_ratings (
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_publications(slug),
  course_version integer not null check (course_version>0),
  course_title text not null,
  rating smallint not null check (rating between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key(user_id,slug)
);
create index runa_course_ratings_version on public.runa_course_ratings(slug,course_version);
alter table public.runa_course_ratings enable row level security;
revoke all on public.runa_course_ratings from public, anon, authenticated;
grant select,delete on public.runa_course_ratings to authenticated;
create policy runa_course_ratings_own_read on public.runa_course_ratings for select to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_course_ratings_own_delete on public.runa_course_ratings for delete to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));

create function runa_member_access.save_course_rating(p_slug text,p_version integer,p_rating integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
begin
  if member is null or p_rating is null or p_rating not between 1 and 5 then return false; end if;

  with publication as (
    select p.slug,p.version,p.title,p.curriculum
    from public.runa_course_publications p
    where p.slug=p_slug and p.version=p_version and p.visible and p.curriculum is not null
      and runa_member_access.can_read_course(p_slug) is true
  ), lessons as (
    select lesson.value->>'id' as id
    from publication p
    cross join lateral jsonb_array_elements(p.curriculum) chapter
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(chapter.value->'lessons')='array' then chapter.value->'lessons' else '[]'::jsonb end
    ) lesson
  ), completed as (
    select count(*)>0 and count(distinct lessons.id)=count(*) and count(progress.lesson_id)=count(*) as ready
    from lessons
    left join public.runa_completed_course_lessons(p_slug) progress on progress.lesson_id::text=lessons.id
  )
  insert into public.runa_course_ratings (user_id,slug,course_version,course_title,rating)
  select member,p.slug,p.version,p.title,p_rating from publication p cross join completed c where c.ready
  on conflict (user_id,slug) do update set
    course_version=excluded.course_version,course_title=excluded.course_title,rating=excluded.rating,updated_at=now();
  return found;
end;
$function$;
revoke all on function runa_member_access.save_course_rating(text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.save_course_rating(text,integer,integer) to authenticated;

create function public.runa_save_course_rating(p_slug text,p_version integer,p_rating integer)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.save_course_rating(p_slug,p_version,p_rating);
$function$;
revoke all on function public.runa_save_course_rating(text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_save_course_rating(text,integer,integer) to authenticated;

create function runa_member_access.admin_course_rating_summary(p_slug text,p_version integer)
returns table(rating smallint,total bigint)
language plpgsql stable security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  return query select r.rating,count(*)
  from public.runa_course_ratings r
  join public.runa_course_publications p on p.slug=r.slug and p.version=r.course_version and p.visible
  where r.slug=p_slug and r.course_version=p_version
  group by r.rating order by r.rating;
end;
$function$;
revoke all on function runa_member_access.admin_course_rating_summary(text,integer) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.admin_course_rating_summary(text,integer) to authenticated;

create function public.runa_admin_course_rating_summary(p_slug text,p_version integer)
returns table(rating smallint,total bigint)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.admin_course_rating_summary(p_slug,p_version);
$function$;
revoke all on function public.runa_admin_course_rating_summary(text,integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_admin_course_rating_summary(text,integer) to authenticated;

notify pgrst, 'reload schema';
