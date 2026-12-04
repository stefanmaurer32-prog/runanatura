-- Run as the database owner. All fixtures and writes are rolled back.
begin;

select set_config('runa.qa_admin', (select user_id::text from public.user_roles where role in ('admin', 'superadmin') limit 1), true) is not null;

insert into auth.users (id,email,email_confirmed_at,is_anonymous)
values
 ('1130fc6e-9420-4647-923d-0b98462cc2f4','runa-course-audio-1@example.invalid',now(),false),
 ('3eb46eb6-cc94-4bbb-b646-c390d1bc3570','runa-course-audio-2@example.invalid',now(),false);
insert into public.user_roles (user_id,role) values
 ('1130fc6e-9420-4647-923d-0b98462cc2f4','member'),
 ('3eb46eb6-cc94-4bbb-b646-c390d1bc3570','member');

insert into public.runa_audio_entries (id,kind,title,audio_key,uploaded_at,visible,price_rappen,duration_seconds)
values
 ('cec2b5dc-0348-4103-ac27-7b759acd3132','m4a','Geschützte Test-Meditation',
  'audiothek/cec2b5dc-0348-4103-ac27-7b759acd3132/' || repeat('e',64) || '.m4a',now(),true,900,120);

set local role authenticated;
do $test$
declare
  course_slug text := '51c5a077-fbdd-4f9a-a459-0ee55c43ab28';
  insight_id text := 'b9468ced-1eb5-4c96-a160-e0d82fed06bd';
  paid_id text := 'cec2b5dc-0348-4103-ac27-7b759acd3132';
  first_lesson uuid := '105433de-a48a-4c2b-a7be-4226c07e2530';
  second_lesson uuid := '54505ccb-d52e-4cb0-a0e7-d25e5792f3ef';
  first_user text := '1130fc6e-9420-4647-923d-0b98462cc2f4';
  second_user text := '3eb46eb6-cc94-4bbb-b646-c390d1bc3570';
  v_playlist uuid;
  v_category uuid;
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa.qa_admin'), true);
  insert into public.runa_audio_categories(name) values ('Rollback-Kategorie') returning id into v_category;
  insert into public.runa_audio_entries (id,kind,title,source_url,widget_url,category_id)
  values (insight_id,'insight','Geplante Hörprobe',
    'https://insighttimer.com/qa/meditation', 'https://widgets.insighttimer.com/playlist/qa', v_category);
  update public.runa_audio_entries set visible=true,release_at=now()+interval '1 day' where id=insight_id;
  if not public.runa_manage_audio_entitlement(paid_id,'runa-course-audio-1@example.invalid',true) then
    raise exception 'An admin could not grant access';
  end if;

  insert into public.runa_course_drafts(slug,title,body,curriculum)
  values (course_slug,'Rollback-Kurs','Einführung','[]');
  if public.runa_set_course_publication(course_slug,1,true) then raise exception 'An empty course was published'; end if;
  update public.runa_course_drafts set curriculum = '[
    {"id":"0bd67c4e-d659-4059-a821-bfc9dd8fcbb5","title":"Kapitel","lessons":[
      {"id":"105433de-a48a-4c2b-a7be-4226c07e2530","title":"Erste Lektion","text":"Ein Text","exercise":"Eine Übung","minutes":2},
      {"id":"54505ccb-d52e-4cb0-a0e7-d25e5792f3ef","title":"Zweite Lektion","text":"Ein anderer Text","exercise":"","minutes":null}
    ]}
  ]' where slug=course_slug;

  perform set_config('request.jwt.claim.sub', first_user, true);
  if exists (select 1 from public.runa_audio_entries where id=insight_id)
    or exists (select 1 from public.runa_course_drafts where slug=course_slug) then
    raise exception 'Scheduled entry or draft leaked';
  end if;
  if not exists (select 1 from public.runa_audio_entitlements where entry_id=paid_id) then
    raise exception 'Assigned entitlement was not visible';
  end if;
  if public.runa_set_course_lesson(course_slug,first_lesson,1,true) then
    raise exception 'Completion was accepted for a draft lesson';
  end if;
  if public.runa_manage_audio_entitlement(paid_id,'runa-course-audio-2@example.invalid',true) then
    raise exception 'A member could grant paid access';
  end if;
  insert into public.runa_audio_listening (entry_id,favorite,resume_seconds) values (paid_id,true,45);
  insert into public.runa_audio_playlists(name) values ('Meine Test-Playlist') returning id into v_playlist;
  insert into public.runa_audio_playlist_items (playlist_id,entry_id) values (v_playlist,paid_id);

  perform set_config('request.jwt.claim.sub', second_user, true);
  if exists (select 1 from public.runa_audio_entitlements where entry_id=paid_id)
    or exists (select 1 from public.runa_audio_listening where entry_id=paid_id)
    or exists (select 1 from public.runa_audio_playlist_items where playlist_id=v_playlist) then
    raise exception 'Member-specific listening data leaked';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.qa_admin'), true);
  update public.runa_audio_entries set release_at=now()-interval '1 second' where id=insight_id;
  if not public.runa_set_course_publication(course_slug,1,true) then raise exception 'Course publication failed'; end if;

  perform set_config('request.jwt.claim.sub', first_user, true);
  if not exists (select 1 from public.runa_audio_entries where id=insight_id) then raise exception 'Scheduled audio never became visible'; end if;
  if not public.runa_set_course_lesson(course_slug,first_lesson,1,true)
    or not public.runa_set_course_lesson(course_slug,second_lesson,1,true) then raise exception 'Lesson completion failed'; end if;
  if (select count(*) from public.runa_completed_course_lessons(course_slug)) <> 2 then
    raise exception 'Lesson progress was not stored';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.qa_admin'), true);
  update public.runa_course_drafts set curriculum=jsonb_set(curriculum,'{0,lessons,1,text}','"Überarbeitete Lektion"') where slug=course_slug;

  perform set_config('request.jwt.claim.sub', first_user, true);
  if (select count(*) from public.runa_completed_course_lessons(course_slug)) <> 2 then
    raise exception 'A saved draft changed the current course';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.qa_admin'), true);
  if not public.runa_set_course_publication(course_slug,2,true) then raise exception 'Course revision failed'; end if;
  if not public.runa_manage_audio_entitlement(paid_id,'runa-course-audio-1@example.invalid',false) then raise exception 'Revocation failed'; end if;

  perform set_config('request.jwt.claim.sub', first_user, true);
  if (select count(*) from public.runa_completed_course_lessons(course_slug) where lesson_id=first_lesson) <> 1
    or (select count(*) from public.runa_completed_course_lessons(course_slug) where lesson_id=second_lesson) <> 0 then
    raise exception 'An edited lesson reset the wrong progress';
  end if;
  if public.runa_set_course_lesson(course_slug,second_lesson,1,true) then raise exception 'A stale lesson can be marked complete'; end if;
  if exists (select 1 from public.runa_audio_entitlements where entry_id=paid_id) then raise exception 'Revoked entitlement still visible'; end if;
end;
$test$;
reset role;
rollback;
select 'passed' as meditation_and_course_rollback, booking_mode from public.booking_security_settings where id=1;
