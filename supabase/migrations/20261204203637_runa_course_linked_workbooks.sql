alter table public.runa_course_drafts
  drop constraint runa_course_draft_details_shape,
  add constraint runa_course_draft_details_shape check (
    jsonb_typeof(details)='object'
    and details - array['coverImage','audience','prerequisites','introVideo','linkedWorkbook'] = '{}'::jsonb
    and (not (details ? 'coverImage') or (jsonb_typeof(details->'coverImage')='string' and char_length(details->>'coverImage')<=1400))
    and (not (details ? 'audience') or (jsonb_typeof(details->'audience')='string' and char_length(details->>'audience')<=600))
    and (not (details ? 'prerequisites') or (jsonb_typeof(details->'prerequisites')='string' and char_length(details->>'prerequisites')<=600))
    and (not (details ? 'introVideo') or (jsonb_typeof(details->'introVideo')='string' and char_length(details->>'introVideo')<=1400))
    and (not (details ? 'linkedWorkbook') or (
      not is_workbook and curriculum is not null and jsonb_typeof(details->'linkedWorkbook')='string'
      and details->>'linkedWorkbook' <> slug
      and (details->>'linkedWorkbook') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ))
  );

alter table public.runa_course_publications
  drop constraint runa_course_published_details_shape,
  add constraint runa_course_published_details_shape check (
    jsonb_typeof(details)='object'
    and details - array['coverImage','audience','prerequisites','introVideo','linkedWorkbook'] = '{}'::jsonb
    and (not (details ? 'coverImage') or (jsonb_typeof(details->'coverImage')='string' and char_length(details->>'coverImage')<=1400))
    and (not (details ? 'audience') or (jsonb_typeof(details->'audience')='string' and char_length(details->>'audience')<=600))
    and (not (details ? 'prerequisites') or (jsonb_typeof(details->'prerequisites')='string' and char_length(details->>'prerequisites')<=600))
    and (not (details ? 'introVideo') or (jsonb_typeof(details->'introVideo')='string' and char_length(details->>'introVideo')<=1400))
    and (not (details ? 'linkedWorkbook') or (
      not is_workbook and curriculum is not null and jsonb_typeof(details->'linkedWorkbook')='string'
      and details->>'linkedWorkbook' <> slug
      and (details->>'linkedWorkbook') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ))
  );

create or replace function runa_member_access.course_catalog(p_slug text)
returns table(slug text,title text,summary text,is_course boolean,
  price_rappen integer,package_only boolean,can_open boolean,package_names text[],is_workbook boolean,details jsonb)
language sql stable security definer
set search_path = ''
as $function$
  select item.slug, item.title, item.summary, item.curriculum is not null,
    coalesce(rule.price_rappen,0), coalesce(rule.package_only,false), runa_member_access.can_read_course(item.slug),
    array(
      select p.name from public.runa_membership_courses linked
      join public.runa_membership_packages p on p.id = linked.package_id
      where linked.slug = item.slug and p.listed order by p.name
    ), item.is_workbook, item.details - array['introVideo','linkedWorkbook']
  from public.runa_course_publications item
  left join public.runa_course_access_settings rule on rule.slug = item.slug
  where item.visible and (p_slug is null or item.slug = p_slug)
    and auth.uid() is not null and (select public.runa_community_access())
  order by item.published_at desc, item.slug;
$function$;

-- Connect the two editorial examples while both are still untouched private drafts.
update public.runa_course_drafts course
  set details=course.details || jsonb_build_object('linkedWorkbook',book.slug),
    revision=course.revision+1
  from public.runa_course_drafts book
  where course.slug=md5('runa-learning-self-connection-v1/course')::uuid::text
    and book.slug=md5('runa-learning-self-connection-v1/workbook')::uuid::text
    and course.revision=2 and book.revision=2 and book.is_workbook and not book.is_template
    and not (course.details ? 'linkedWorkbook')
    and not exists (select 1 from public.runa_course_publications p where p.slug in (course.slug,book.slug));
