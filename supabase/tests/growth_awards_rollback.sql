-- Test accounts, achievements and journal entries are discarded at rollback.
begin;
do $fixtures$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  course text := gen_random_uuid()::text;
  track text := gen_random_uuid()::text;
  goal uuid := gen_random_uuid();
  rule uuid := gen_random_uuid();
  lesson uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Zurich')::date;
  curriculum jsonb := jsonb_build_array(jsonb_build_object('lessons',jsonb_build_array(jsonb_build_object('id',lesson::text))));
begin
  perform set_config('runa.growth_owner',owner_id::text,true);
  perform set_config('runa.growth_other',other_id::text,true);
  perform set_config('runa.growth_rule',rule::text,true);
  perform set_config('runa.growth_track',track,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (owner_id,owner_id||'@example.invalid',now(),false),(other_id,other_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values(owner_id,'member'),(other_id,'member');
  insert into public.runa_compass_results(user_id,slug,source_revision,summary)
  values(owner_id,'natur-kompass',1,'{"title":"Private Auswertung","themes":[],"goals":[]}');
  insert into public.runa_development_goals(id,user_id,title) values(goal,owner_id,'Privates Ziel');
  insert into public.runa_development_check_ins(id,user_id,goal_id,recorded_on,progress)
  values(gen_random_uuid(),owner_id,goal,today,100),(gen_random_uuid(),owner_id,goal,today,100);
  insert into public.runa_course_drafts(slug,title,body) values(course,'Privater Testkurs','Test');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum) values(course,'Privater Testkurs','','Test',curriculum);
  insert into public.runa_course_lesson_progress(user_id,slug,lesson_id,content_hash)
  values(owner_id,course,lesson,public.runa_course_lesson_hash(curriculum,lesson));
  insert into public.runa_audio_entries(id,kind,title,audio_key,uploaded_at,visible,duration_seconds)
  values(track,'mp3','Testmeditation','audiothek/'||track||'/'||repeat('a',64)||'.mp3',now(),true,90);
  insert into public.runa_growth_award_rules(id,title,message,metric,threshold,active)
  values(rule,'Testauszeichnung','Private Testauszeichnung','goal',1,true);
end;
$fixtures$;

set local role authenticated;
do $ownership$
declare
  snapshot jsonb;
  today date := (now() at time zone 'Europe/Zurich')::date;
  earned uuid := current_setting('runa.growth_rule')::uuid;
  owner_id uuid := current_setting('runa.growth_owner')::uuid;
begin
  if has_function_privilege('anon','public.runa_growth_overview(text,date)','EXECUTE')
    or has_table_privilege('authenticated','public.runa_growth_awards','INSERT') then
    raise exception 'An anonymous or browser client can read or issue awards directly';
  end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  insert into public.runa_growth_journal(kind,recorded_on,title,note) values
    ('workshop',today,'Workshop selbst erfasst','Privater Tagebuchinhalt'),('task',today,'Aufgabe erledigt','');
  insert into public.runa_growth_audio_completions(entry_id) values(current_setting('runa.growth_track'));
  snapshot := public.runa_growth_overview('year');
  if snapshot->'totals'->>'compass' is distinct from '1' or snapshot->'totals'->>'goal' is distinct from '1'
    or snapshot->'totals'->>'course' is distinct from '1' or snapshot->'totals'->>'meditation' is distinct from '1'
    or snapshot->'totals'->>'task' is distinct from '1' or snapshot->'period'->>'workshop' is distinct from '1' then
    raise exception 'Development activity was counted incorrectly';
  end if;
  if jsonb_array_length(snapshot->'series')<>1 or snapshot::text like '%Privater Tagebuchinhalt%' then
    raise exception 'Timeline period is wrong or it contains journal details';
  end if;
  perform public.runa_growth_overview('week');
  if public.runa_growth_overview('month','2000-03-19')->>'from' is distinct from '2000-03-01'
    or public.runa_growth_overview('month','2000-03-19')->>'to' is distinct from '2000-03-31'
    or jsonb_array_length(public.runa_growth_overview('month','2000-03-19')->'timeline')<>0 then
    raise exception 'Historical results were not limited to their calendar period';
  end if;
  if (select count(*) from public.runa_growth_awards where rule_id=earned)<>1 then
    raise exception 'An award was duplicated or not issued';
  end if;
  begin
    insert into public.runa_growth_journal(kind,recorded_on,title) values('milestone',today+1,'Zukünftiger Eintrag');
    raise exception 'A future journal date was accepted';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.growth_other'),true);
  if exists(select 1 from public.runa_growth_journal where user_id=owner_id)
    or exists(select 1 from public.runa_growth_awards where user_id=owner_id)
    or exists(select 1 from public.runa_growth_audio_completions where user_id=owner_id)
    or exists(select 1 from public.runa_growth_award_rules where id=earned)
    or jsonb_array_length(public.runa_growth_overview('month')->'awards')<>0 then
    raise exception 'A member can see a different member or administrator record';
  end if;
end;
$ownership$;
reset role;

rollback;
select 'passed' as growth_awards_rollback,booking_mode from public.booking_security_settings where id=1;
