begin;

do $fixtures$
declare
  editor_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  if has_function_privilege('authenticated','runa_member_access.release_due_courses()','execute')
    or has_function_privilege('anon','public.runa_set_course_release_schedule(text,integer,timestamptz)','execute')
    or has_table_privilege('anon','public.runa_course_release_schedule','select')
    or has_table_privilege('authenticated','public.runa_course_release_schedule','insert')
    or has_table_privilege('authenticated','public.runa_course_release_schedule','update') then
    raise exception 'Scheduling access is too broad';
  end if;
  if not exists(select 1 from cron.job where jobname='runa-course-publication' and active
    and schedule='* * * * *' and command='select runa_member_access.release_due_courses();') then
    raise exception 'Publication job is not registered';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (editor_id,editor_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (editor_id,'admin'),(member_id,'member');
  perform set_config('runa.schedule_editor',editor_id::text,true);
  perform set_config('runa.schedule_member',member_id::text,true);
  perform set_config('runa.schedule_existing',gen_random_uuid()::text,true);
  perform set_config('runa.schedule_first',gen_random_uuid()::text,true);
  perform set_config('runa.schedule_cancelled',gen_random_uuid()::text,true);
  perform set_config('runa.schedule_hidden',gen_random_uuid()::text,true);
end;
$fixtures$;

set local role authenticated;
do $planning$
declare
  editor_id uuid := current_setting('runa.schedule_editor')::uuid;
  member_id uuid := current_setting('runa.schedule_member')::uuid;
  course text := current_setting('runa.schedule_existing');
  first_course text := current_setting('runa.schedule_first');
  cancelled_course text := current_setting('runa.schedule_cancelled');
  hidden_course text := current_setting('runa.schedule_hidden');
  template text := gen_random_uuid()::text;
  incomplete text := gen_random_uuid()::text;
  future timestamptz := now()+interval '1 day';
  launch_version bigint;
begin
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  insert into public.runa_course_drafts(slug,title,body) values
    (course,'QA Aktive Fassung','Aktiv'),(first_course,'QA Erste Freigabe','Erstveröffentlichung'),
    (cancelled_course,'QA Aufgehoben','Entwurf'),(hidden_course,'QA Ausblenden','Entwurf');
  insert into public.runa_course_drafts(slug,title,body,is_template)
    values(template,'QA Vorlage','Entwurf',true);
  insert into public.runa_course_drafts(slug,title,body,curriculum)
    values(incomplete,'QA Unvollständig','Entwurf','[]');
  if public.runa_set_course_release_schedule(template,1,future)
    or public.runa_set_course_release_schedule(incomplete,1,future)
    or public.runa_set_course_release_schedule(first_course,1,now()-interval '1 minute')
    or public.runa_set_course_release_schedule(first_course,1,'infinity') then
    raise exception 'An invalid publication was scheduled';
  end if;

  if not public.runa_set_course_publication(course,1,true) then raise exception 'Manual initial release failed'; end if;
  if not public.runa_set_course_publication(hidden_course,1,true) then raise exception 'Manual initial release failed'; end if;
  update public.runa_course_drafts set title='QA Geplante Fassung',body='Geplanter Inhalt',revision=3 where slug=course;
  select id into strict launch_version from public.runa_course_draft_versions where slug=course and title='QA Geplante Fassung';
  if not public.runa_set_course_release_schedule(course,3,future) then raise exception 'Planning the active course failed'; end if;
  if not public.runa_set_course_release_schedule(first_course,1,future) then raise exception 'Planning the first release failed'; end if;
  if not public.runa_set_course_release_schedule(cancelled_course,1,future) then raise exception 'Planning before cancellation failed'; end if;
  if not public.runa_set_course_release_schedule(hidden_course,2,future) then raise exception 'Planning before hiding failed'; end if;
  if not public.runa_set_course_release_schedule(cancelled_course,2,null) then raise exception 'Cancellation failed'; end if;
  if not public.runa_set_course_publication(hidden_course,3,false) then raise exception 'Manual hide failed'; end if;
  if exists(select 1 from public.runa_course_release_schedule where slug in (hidden_course,cancelled_course)) then
    raise exception 'Cancellation or manual hide left a live plan';
  end if;

  update public.runa_course_drafts set title='QA Späterer Entwurf',body='Ungeprüfter Inhalt',revision=5 where slug=course;
  if public.runa_set_course_release_schedule(course,4,null)
    or not exists(select 1 from public.runa_course_release_schedule s where s.slug=course
      and s.version_id=launch_version and s.release_at=future) then
    raise exception 'Later edits or a stale admin form changed the scheduled snapshot';
  end if;
  if not public.runa_set_course_release_schedule(first_course,2,future+interval '1 hour') then raise exception 'Rescheduling failed'; end if;
  if (select release_at from public.runa_course_release_schedule where slug=first_course) <> future+interval '1 hour' then
    raise exception 'New release time was not stored';
  end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_course_release_schedule)
    or exists(select 1 from public.runa_course_catalog(first_course))
    or not exists(select 1 from public.runa_course_catalog(course) c where c.title='QA Aktive Fassung')
    or public.runa_set_course_release_schedule(course,5,null) then
    raise exception 'Future content, private plan or admin operation leaked to a member';
  end if;
end;
$planning$;

reset role;
do $clock$
declare
  course text := current_setting('runa.schedule_existing');
  first_course text := current_setting('runa.schedule_first');
begin
  -- Advance only the isolated test rows. A later rollback removes all fixtures.
  if exists(select 1 from public.runa_course_publications where slug=first_course) then
    raise exception 'A new course was published before the release time';
  end if;
  update public.runa_course_release_schedule
    set release_at=clock_timestamp()-interval '1 minute' where slug in (course,first_course);
  perform runa_member_access.release_due_courses();
  if not exists(select 1 from public.runa_course_publications p where p.slug=course
    and p.title='QA Geplante Fassung' and p.version=2 and p.visible)
    or not exists(select 1 from public.runa_course_publications p where p.slug=first_course and p.visible)
    or exists(select 1 from public.runa_course_release_schedule where slug in (course,first_course))
    or not exists(select 1 from public.runa_course_drafts d where d.slug=course and d.title='QA Späterer Entwurf' and d.revision=6) then
    raise exception 'The worker failed to release the chosen snapshot and preserve the later draft';
  end if;

  perform runa_member_access.release_due_courses();
  if not exists(select 1 from public.runa_course_publications p where p.slug=course and p.version=2)
    or exists(select 1 from public.runa_course_publications where slug=current_setting('runa.schedule_cancelled'))
    or exists(select 1 from public.runa_course_publications where slug=current_setting('runa.schedule_hidden') and visible) then
    raise exception 'The worker repeated or published a withdrawn plan';
  end if;
end;
$clock$;
select 'Publishing schedule, snapshot isolation, rescheduling, cancellation and role boundaries passed' as result;
rollback;
