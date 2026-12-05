create function runa_member_access.admin_course_participants(p_slug text,p_search text,p_state text,p_page integer)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true or not exists (
    select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.is_anonymous is false and u.email is not null
  ) then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_search is null or char_length(p_search)>120 or p_page is null or p_page not between 1 and 9999
     or p_state is null or p_state not in ('alle','offen','abgeschlossen') then
    raise exception 'Invalid participant filters' using errcode='22023';
  end if;

  return (
    with publication as (
      select p.title,p.version,p.curriculum,s.starts_on,
        not exists(
          select 1 from public.runa_course_access_settings rule
          where rule.slug=p.slug and (rule.package_only or rule.price_rappen>0)
        ) as free
      from public.runa_course_publications p
      left join public.runa_common_course_starts s on s.slug=p.slug
      where p.slug=p_slug and p.visible and p.curriculum is not null
    ), lessons as materialized (
      select lesson.value->>'id' as id,p.curriculum
      from publication p
      cross join lateral jsonb_array_elements(p.curriculum) chapter
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(chapter.value->'lessons')='array' then chapter.value->'lessons' else '[]'::jsonb end
      ) lesson
    ), hashes as materialized (
      select l.id::uuid as id,public.runa_course_lesson_hash(l.curriculum,l.id::uuid) as hash
      from lessons l where l.id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ), totals as (
      select count(*)::integer as lesson_count from hashes
    ), progress as (
      select r.user_id,count(h.id)::integer as completed
      from public.runa_course_lesson_progress r
      left join hashes h on h.id=r.lesson_id and h.hash=r.content_hash
      where r.slug=p_slug
      group by r.user_id
    ), assigned as (
      select e.user_id,'individual'::text as source
      from public.runa_course_entitlements e where e.slug=p_slug
      union all
      select w.user_id,
        case when w.starts_on>(now() at time zone 'Europe/Zurich')::date then 'scheduled_window' else 'window' end
      from public.runa_course_access_windows w
      where w.slug=p_slug and w.ends_on>=(now() at time zone 'Europe/Zurich')::date
      union all
      select m.user_id,case when m.starts_at>now() then 'scheduled_package' else 'package' end
      from public.runa_membership_courses c
      join public.runa_membership_assignments m on m.package_id=c.package_id
      where c.slug=p_slug and m.revoked_at is null and (m.expires_at is null or m.expires_at>now())
    ), sources as (
      select a.user_id,array_agg(distinct a.source order by a.source) as kinds
      from assigned a group by a.user_id
    ), members as (
      select coalesce(a.user_id,r.user_id) as id,coalesce(r.completed,0) as completed,
        coalesce(a.kinds,array[]::text[]) as sources
      from sources a full join progress r on r.user_id=a.user_id
    ), named as (
      select m.id, m.completed, m.sources, u.email,
        concat_ws(' ',nullif(btrim(profile.first_name),''),nullif(btrim(profile.last_name),'')) as name
      from members m
      join auth.users u on u.id=m.id and u.email_confirmed_at is not null and u.is_anonymous is false and u.email is not null
      left join public.profiles profile on profile.id=u.id
      where exists (select 1 from public.user_roles r where r.user_id=u.id and r.role='member')
    ), filtered as materialized (
      select n.id,n.completed,n.sources,n.email,n.name,lower(coalesce(nullif(n.name,''),n.email)) as sort_key
      from named n cross join totals t
      where (
        p_state='alle' or (p_state='abgeschlossen' and t.lesson_count>0 and n.completed=t.lesson_count)
        or (p_state='offen' and n.completed<t.lesson_count)
      ) and not exists (
        select 1 from regexp_split_to_table(lower(btrim(p_search)), '[[:space:]]+') as term
        where strpos(lower(concat_ws(' ',n.name,n.email)),term)=0
      )
    ), page as (
      select f.* from filtered f order by f.sort_key,f.id limit 20 offset (p_page-1)*20
    )
    select jsonb_build_object(
      'title',p.title,'version',p.version,'lesson_count',t.lesson_count,'starts_on',p.starts_on,'free',p.free,
      'total',(select count(*) from filtered),
      'participants',coalesce((
        select jsonb_agg(jsonb_build_object(
          'name',r.name,'email',r.email,'completed',r.completed,'sources',r.sources
        ) order by r.sort_key,r.id) from page r
      ),'[]'::jsonb)
    )
    from publication p cross join totals t
  );
end;
$function$;
revoke all on function runa_member_access.admin_course_participants(text,text,text,integer) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.admin_course_participants(text,text,text,integer) to authenticated;

create function public.runa_admin_course_participants(p_slug text,p_search text,p_state text,p_page integer)
returns jsonb
language sql stable security invoker
set search_path = ''
as $function$
  select runa_member_access.admin_course_participants(p_slug,p_search,p_state,p_page);
$function$;
revoke all on function public.runa_admin_course_participants(text,text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.runa_admin_course_participants(text,text,text,integer) to authenticated;

notify pgrst, 'reload schema';
