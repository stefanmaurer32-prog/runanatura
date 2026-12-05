begin;

do $fixtures$
declare
  editor_id uuid := gen_random_uuid();
  learner_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (editor_id,editor_id||'@example.invalid',now(),false),(learner_id,learner_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (editor_id,'admin'),(learner_id,'member');
  perform set_config('runa.audio_block_editor',editor_id::text,true);
  perform set_config('runa.audio_block_learner',learner_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  editor_id uuid := current_setting('runa.audio_block_editor')::uuid;
  learner_id uuid := current_setting('runa.audio_block_learner')::uuid;
  course text := gen_random_uuid()::text;
  audio text := gen_random_uuid()::text;
  spare text := gen_random_uuid()::text;
  outline jsonb := jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Kapitel','lessons',
    jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'title','Lektion','text','Lerntext','exercise','','minutes',5))
  ));
  with_audio jsonb := jsonb_set(outline,'{0,lessons,0,blocks}',jsonb_build_array(
    jsonb_build_object('id',gen_random_uuid(),'kind','audio','text','','audioId',audio)
  ));
begin
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  begin
    insert into public.runa_course_drafts(slug,title,body,curriculum) values(course,'Testkurs','Text',with_audio);
    raise exception 'A missing meditation reference was accepted';
  exception when foreign_key_violation then null;
  end;
  insert into public.runa_audio_entries(id,kind,title,widget_url,source_url)
    values(audio,'insight','Meditation QA','https://widgets.insighttimer.com/track/qa','https://insighttimer.com/qa'),
          (spare,'insight','Unbenutzte QA','https://widgets.insighttimer.com/track/qa-spare','https://insighttimer.com/qa-spare');
  update public.runa_audio_entries set visible=true,release_at=now()+interval '1 day',revision=2 where id=audio;
  insert into public.runa_course_drafts(slug,title,body,curriculum) values(course,'Testkurs','Text',with_audio);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Linked course did not publish'; end if;

  perform set_config('request.jwt.claim.sub',learner_id::text,true);
  if exists(select 1 from public.runa_audio_entries where id=audio)
    or not exists(select 1 from public.runa_course_publications where slug=course and visible) then
    raise exception 'The linked audio escaped its release gate';
  end if;
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  update public.runa_audio_entries set release_at=null,revision=3 where id=audio;
  perform set_config('request.jwt.claim.sub',learner_id::text,true);
  if not exists(select 1 from public.runa_audio_entries where id=audio) then raise exception 'Available meditation remained hidden'; end if;

  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  update public.runa_course_drafts set curriculum=outline,revision=3 where slug=course;
  if not public.runa_set_course_publication(course,3,true) then raise exception 'Removing active link failed'; end if;
  update public.runa_audio_entries set lifecycle='trash',visible=false,release_at=null,revision=4 where id=audio;
  update public.runa_audio_entries set lifecycle='trash',revision=2 where id=spare;
  if not exists(select 1 from public.runa_audio_trash_preview(0) row where row.entry_id=audio and 'courses'=any(row.blockers)) then
    raise exception 'The history-only reference was not reported';
  end if;
  if not exists(select 1 from public.runa_queue_audio_purge(jsonb_build_array(jsonb_build_object('id',audio,'revision',4)),'LÖSCHEN') r
      where r.entry_id=audio and r.status='blocked') then raise exception 'The referenced audio could be purged'; end if;
  if not exists(select 1 from public.runa_queue_audio_purge(jsonb_build_array(jsonb_build_object('id',spare,'revision',2)),'LÖSCHEN') r
      where r.entry_id=spare and r.status='done') then raise exception 'An unused audio could not be purged'; end if;
end;
$verify$;
select 'Course meditation links, release visibility, history protection and unused audio cleanup passed' as result;
rollback;
