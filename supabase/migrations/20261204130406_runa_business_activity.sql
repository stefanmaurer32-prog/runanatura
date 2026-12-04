-- Return one aggregate for the private dashboard without broadening source table grants.
create function runa_member_access.business_activity(p_months integer)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  snapshot_at timestamptz := now();
  month_local timestamp := date_trunc('month', snapshot_at at time zone 'Europe/Zurich');
  first_month timestamp;
  first_instant timestamptz;
begin
  if auth.uid() is null or public.is_admin() is distinct from true or not exists (
    select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_months is null or p_months not in (3,6,12) then
    raise exception 'Unsupported activity period' using errcode = '22023';
  end if;
  first_month := month_local - make_interval(months => p_months - 1);
  first_instant := first_month at time zone 'Europe/Zurich';

  return (
    with months as (
      select month from generate_series(first_month,month_local,interval '1 month') as calendar(month)
    ),
    learning as (
      select p.slug,p.version,p.curriculum,p.is_workbook from public.runa_course_publications p where p.visible
    ),
    progress as (
      select mark.user_id from public.runa_course_progress mark
      join learning p on p.slug=mark.slug and p.curriculum is null and p.version=mark.version
      union
      select mark.user_id from public.runa_course_lesson_progress mark
      join learning p on p.slug=mark.slug and p.curriculum is not null
      where public.runa_course_lesson_hash(p.curriculum,mark.lesson_id)=mark.content_hash
    ),
    audio as (
      select
        count(*) filter (where release_at is null or release_at <= snapshot_at) as published,
        count(*) filter (where release_at > snapshot_at) as scheduled
      from public.runa_audio_entries where lifecycle='active' and visible
    ),
    community_posts as (
      select date_trunc('month',created_at at time zone 'Europe/Zurich') as month,count(*) as total
      from public.runa_community_posts
      where not hidden and created_at >= first_instant and created_at <= snapshot_at group by 1
    ),
    community_replies as (
      select date_trunc('month',reply.created_at at time zone 'Europe/Zurich') as month,count(*) as total
      from public.runa_community_replies reply
      join public.runa_community_posts post on post.id=reply.post_id
      where not post.hidden and not reply.hidden and reply.created_at >= first_instant
        and reply.created_at <= snapshot_at group by 1
    )
    select jsonb_build_object(
      'snapshot_at',snapshot_at,
      'published_courses',(select count(*) from learning where curriculum is not null and not is_workbook),
      'published_workbooks',(select count(*) from learning where is_workbook),
      'published_learning_materials',(select count(*) from learning where curriculum is null),
      'members_with_progress',(select count(distinct progress.user_id) from progress
        join public.user_roles r on r.user_id=progress.user_id and r.role='member'
        join auth.users u on u.id=progress.user_id and u.email_confirmed_at is not null and not u.is_anonymous),
      'published_audio',audio.published,
      'scheduled_audio',audio.scheduled,
      'months',(select jsonb_agg(jsonb_build_object(
        'month',to_char(months.month,'YYYY-MM-DD'),
        'community_posts',coalesce(community_posts.total,0),
        'community_replies',coalesce(community_replies.total,0)
      ) order by months.month) from months
        left join community_posts on community_posts.month=months.month
        left join community_replies on community_replies.month=months.month)
    )
    from audio
  );
end;
$function$;
revoke all on function runa_member_access.business_activity(integer) from public,anon,authenticated,service_role;
grant execute on function runa_member_access.business_activity(integer) to authenticated;

create function public.runa_business_activity(p_months integer default 6)
returns jsonb
language sql stable security invoker
set search_path = ''
as $function$
  select runa_member_access.business_activity(p_months);
$function$;
revoke all on function public.runa_business_activity(integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_business_activity(integer) to authenticated;
notify pgrst, 'reload schema';
