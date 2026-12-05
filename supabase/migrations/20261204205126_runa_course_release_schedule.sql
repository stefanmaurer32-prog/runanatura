create extension if not exists pg_cron;

create table public.runa_course_release_schedule (
  slug text primary key references public.runa_course_drafts(slug) on delete cascade,
  version_id bigint not null references public.runa_course_draft_versions(id) on delete cascade,
  release_at timestamptz not null check (isfinite(release_at)),
  failed_at timestamptz
);

create index runa_course_release_schedule_due on public.runa_course_release_schedule(release_at,slug)
  where failed_at is null;

alter table public.runa_course_release_schedule enable row level security;
revoke all on public.runa_course_release_schedule from public, anon, authenticated;
grant select, delete on public.runa_course_release_schedule to authenticated;
create policy runa_course_release_schedule_read on public.runa_course_release_schedule
  for select to authenticated using ((select public.is_admin()));
create policy runa_course_release_schedule_cancel on public.runa_course_release_schedule
  for delete to authenticated using ((select public.is_admin()));

create function runa_member_access.course_version_ready(p_version public.runa_course_draft_versions)
returns boolean
language plpgsql immutable security invoker
set search_path = ''
as $function$
begin
  if p_version.curriculum is null then return not p_version.is_workbook; end if;
  if jsonb_typeof(p_version.curriculum) <> 'array' then return false; end if;
  if jsonb_array_length(p_version.curriculum) = 0 or exists (
    select 1 from jsonb_array_elements(p_version.curriculum) chapter
    where case when jsonb_typeof(chapter.value->'lessons') = 'array'
      then jsonb_array_length(chapter.value->'lessons') = 0 else true end
  ) then return false; end if;

  return not p_version.is_workbook or exists (
    select 1 from jsonb_array_elements(p_version.curriculum) chapter
    cross join lateral jsonb_array_elements(chapter.value->'lessons') lesson
    where jsonb_typeof(lesson.value->'exercise') = 'string' and (lesson.value->>'exercise') ~ '[^[:space:]]'
  );
end;
$function$;
revoke all on function runa_member_access.course_version_ready(public.runa_course_draft_versions) from public, anon, authenticated;
grant execute on function runa_member_access.course_version_ready(public.runa_course_draft_versions) to authenticated;

create function runa_member_access.publish_course_version(p_version public.runa_course_draft_versions)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  with changed as (
    insert into public.runa_course_publications as current_publication (slug,title,summary,body,curriculum,is_workbook,details)
    values (p_version.slug,p_version.title,p_version.summary,p_version.body,p_version.curriculum,p_version.is_workbook,p_version.details)
    on conflict (slug) do update
      set title=excluded.title, summary=excluded.summary, body=excluded.body, curriculum=excluded.curriculum,
        is_workbook=excluded.is_workbook, details=excluded.details, visible=true,
        version=current_publication.version + case when
          (current_publication.title,current_publication.summary,current_publication.body,current_publication.curriculum,current_publication.is_workbook)
          is distinct from (excluded.title,excluded.summary,excluded.body,excluded.curriculum,excluded.is_workbook) then 1 else 0 end,
        published_at=case when
          (current_publication.title,current_publication.summary,current_publication.body,current_publication.curriculum,current_publication.is_workbook,current_publication.details)
          is distinct from (excluded.title,excluded.summary,excluded.body,excluded.curriculum,excluded.is_workbook,excluded.details)
          then now() else current_publication.published_at end
    where not current_publication.visible
      or (current_publication.title,current_publication.summary,current_publication.body,current_publication.curriculum,current_publication.is_workbook,current_publication.details)
        is distinct from (excluded.title,excluded.summary,excluded.body,excluded.curriculum,excluded.is_workbook,excluded.details)
    returning 1
  )
  select exists(select 1 from changed);
$function$;
revoke all on function runa_member_access.publish_course_version(public.runa_course_draft_versions) from public, anon, authenticated;
grant execute on function runa_member_access.publish_course_version(public.runa_course_draft_versions) to authenticated;

create or replace function public.runa_set_course_publication(p_slug text, p_revision integer, p_publish boolean)
returns boolean
language plpgsql security invoker
set search_path = ''
as $function$
declare
  draft public.runa_course_drafts%rowtype;
  saved public.runa_course_draft_versions%rowtype;
begin
  if public.is_admin() is distinct from true or p_publish is null or p_revision not between 1 and 2147483646 then return false; end if;
  select d.* into draft from public.runa_course_drafts d where d.slug=p_slug and d.revision=p_revision for update;
  if not found or draft.is_template then return false; end if;

  if p_publish then
    select * into saved from public.runa_course_draft_versions v where v.slug=draft.slug order by v.id desc limit 1;
    if not found or not runa_member_access.course_version_ready(saved) then return false; end if;
    if not runa_member_access.publish_course_version(saved) then return false; end if;
  else
    update public.runa_course_publications set visible=false where slug=p_slug and visible;
    if not found then return false; end if;
  end if;

  delete from public.runa_course_release_schedule where slug=p_slug;
  update public.runa_course_drafts set revision=revision+1 where slug=p_slug;
  return true;
end;
$function$;

create function runa_member_access.set_course_release_schedule(p_slug text, p_revision integer, p_release_at timestamptz)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  draft public.runa_course_drafts%rowtype;
  saved public.runa_course_draft_versions%rowtype;
begin
  if public.is_admin() is distinct from true or p_revision not between 1 and 2147483646 then return false; end if;
  select d.* into draft from public.runa_course_drafts d where d.slug=p_slug and d.revision=p_revision for update;
  if not found or draft.is_template then return false; end if;

  if p_release_at is null then
    delete from public.runa_course_release_schedule where slug=p_slug;
    if not found then return false; end if;
  else
    if not isfinite(p_release_at) or p_release_at <= clock_timestamp() then return false; end if;
    select * into saved from public.runa_course_draft_versions v where v.slug=draft.slug order by v.id desc limit 1;
    if not found or not runa_member_access.course_version_ready(saved) then return false; end if;
    insert into public.runa_course_release_schedule (slug,version_id,release_at)
      values (draft.slug,saved.id,p_release_at)
      on conflict (slug) do update
        set version_id=excluded.version_id, release_at=excluded.release_at, failed_at=null;
  end if;

  update public.runa_course_drafts set revision=revision+1 where slug=p_slug;
  return true;
end;
$function$;
revoke all on function runa_member_access.set_course_release_schedule(text,integer,timestamptz) from public, anon, authenticated;
grant execute on function runa_member_access.set_course_release_schedule(text,integer,timestamptz) to authenticated;

create function public.runa_set_course_release_schedule(p_slug text, p_revision integer, p_release_at timestamptz)
returns boolean language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_course_release_schedule(p_slug,p_revision,p_release_at);
$function$;
revoke all on function public.runa_set_course_release_schedule(text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.runa_set_course_release_schedule(text,integer,timestamptz) to authenticated;

create function runa_member_access.release_due_courses()
returns integer
language plpgsql security invoker
set search_path = ''
as $function$
declare
  candidate record;
  planned public.runa_course_release_schedule%rowtype;
  saved public.runa_course_draft_versions%rowtype;
  due_at timestamptz := statement_timestamp();
  processed integer := 0;
begin
  -- Lock the draft first, as do the administrator's save, schedule and direct publication.
  for candidate in
    select d.slug,d.is_template,d.revision from public.runa_course_release_schedule s
    join public.runa_course_drafts d on d.slug=s.slug
    where s.failed_at is null and s.release_at <= due_at
    order by s.release_at,s.slug limit 30
    for update of d skip locked
  loop
    select s.* into planned from public.runa_course_release_schedule s
      where s.slug=candidate.slug and s.failed_at is null and s.release_at <= due_at for update;
    if not found then continue; end if;

    begin
      select v.* into saved from public.runa_course_draft_versions v
        where v.slug=planned.slug and v.id=planned.version_id;
      if not found or candidate.is_template or candidate.revision >= 2147483647
        or not runa_member_access.course_version_ready(saved) then
        update public.runa_course_release_schedule set failed_at=clock_timestamp() where slug=planned.slug;
        continue;
      end if;

      perform runa_member_access.publish_course_version(saved);
      delete from public.runa_course_release_schedule where slug=planned.slug;
      update public.runa_course_drafts set revision=revision+1 where slug=planned.slug;
      processed := processed+1;
    exception when check_violation or foreign_key_violation then
      update public.runa_course_release_schedule set failed_at=clock_timestamp() where slug=planned.slug;
    end;
  end loop;
  return processed;
end;
$function$;
revoke all on function runa_member_access.release_due_courses() from public, anon, authenticated;

select cron.schedule('runa-course-publication', '* * * * *', 'select runa_member_access.release_due_courses();');
notify pgrst, 'reload schema';
