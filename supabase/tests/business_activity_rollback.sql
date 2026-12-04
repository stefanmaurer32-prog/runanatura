-- Test only. Synthetic source rows and claims are discarded on rollback.
begin;
select set_config('runa.activity_admin',(
  select r.user_id::text from public.user_roles r join auth.users u on u.id=r.user_id
  where r.role in ('admin','superadmin') and u.email_confirmed_at is not null and not u.is_anonymous limit 1
),true);

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('runa.activity_admin'),true);
select set_config('runa.activity_before',public.runa_business_activity(3)::text,true);
reset role;

do $fixtures$
declare
  start_month timestamptz := date_trunc('month',now() at time zone 'Europe/Zurich') at time zone 'Europe/Zurich';
  member_id uuid := gen_random_uuid();
  stale_member uuid := gen_random_uuid();
  post_visible uuid := gen_random_uuid();
  post_hidden uuid := gen_random_uuid();
  legacy text := gen_random_uuid()::text;
  course text := gen_random_uuid()::text;
  workbook text := gen_random_uuid()::text;
  withdrawn text := gen_random_uuid()::text;
  lesson uuid := gen_random_uuid();
  curriculum jsonb := jsonb_build_array(jsonb_build_object(
    'lessons',jsonb_build_array(jsonb_build_object('id',lesson::text,'exercise','QA-PRIVATE-ACTIVITY'))
  ));
begin
  perform set_config('runa.activity_member',member_id::text,true);
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (member_id,member_id::text||'@example.invalid',now(),false),
    (stale_member,stale_member::text||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values(member_id,'member'),(stale_member,'member');

  insert into public.runa_course_drafts(slug,title,body) values
    (legacy,'Test-Lernmaterial','Test'),(course,'Test-Kurs','Test'),
    (workbook,'Test-Arbeitsbuch','Test'),(withdrawn,'Test zurückgezogen','Test');
  insert into public.runa_course_publications(slug,title,summary,body,curriculum,is_workbook,visible) values
    (legacy,'Test-Lernmaterial','','Test',null,false,true),(course,'Test-Kurs','','Test',curriculum,false,true),
    (workbook,'Test-Arbeitsbuch','','Test',curriculum,true,true),(withdrawn,'Test zurückgezogen','','Test',curriculum,false,false);
  insert into public.runa_course_progress(user_id,slug,version) values(member_id,legacy,1),(stale_member,legacy,2);
  insert into public.runa_course_lesson_progress(user_id,slug,lesson_id,content_hash) values
    (member_id,course,lesson,public.runa_course_lesson_hash(curriculum,lesson)),
    (stale_member,course,lesson,repeat('0',64)),
    (stale_member,withdrawn,lesson,public.runa_course_lesson_hash(curriculum,lesson));

  insert into public.runa_audio_entries(id,kind,title,widget_url,visible,release_at,lifecycle) values
    (gen_random_uuid()::text,'insight','Freigegeben','https://widgets.insighttimer.com/playlist/test',true,now(),'active'),
    (gen_random_uuid()::text,'insight','Geplant','https://widgets.insighttimer.com/playlist/test',true,now()+interval '1 day','active'),
    (gen_random_uuid()::text,'insight','Entwurf','https://widgets.insighttimer.com/playlist/test',false,now()+interval '2 days','active'),
    (gen_random_uuid()::text,'insight','Archiv','https://widgets.insighttimer.com/playlist/test',false,null,'archived'),
    (gen_random_uuid()::text,'insight','Papierkorb','https://widgets.insighttimer.com/playlist/test',false,null,'trash');

  insert into public.runa_community_posts(id,author,title,body,hidden,created_at) values
    (post_visible,'Test','Test','QA-PRIVATE-ACTIVITY',false,start_month),
    (post_hidden,'Test','Test','QA-PRIVATE-ACTIVITY',true,start_month),
    (gen_random_uuid(),'Test','Test','QA-PRIVATE-ACTIVITY',false,start_month-interval '1 second'),
    (gen_random_uuid(),'Test','Test','QA-PRIVATE-ACTIVITY',false,now()+interval '1 day');
  insert into public.runa_community_replies(id,post_id,author,body,hidden,created_at) values
    (gen_random_uuid(),post_visible,'Test','QA-PRIVATE-ACTIVITY',false,now()),
    (gen_random_uuid(),post_visible,'Test','QA-PRIVATE-ACTIVITY',true,now()),
    (gen_random_uuid(),post_hidden,'Test','QA-PRIVATE-ACTIVITY',false,now()),
    (gen_random_uuid(),post_visible,'Test','QA-PRIVATE-ACTIVITY',false,now()+interval '1 day');
end;
$fixtures$;

set local role authenticated;
do $checks$
declare
  baseline jsonb := current_setting('runa.activity_before')::jsonb;
  actual jsonb;
  metric text;
begin
  if has_function_privilege('anon','public.runa_business_activity(integer)','EXECUTE')
    or has_function_privilege('anon','runa_member_access.business_activity(integer)','EXECUTE') then
    raise exception 'Anonymous activity access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.activity_member'),true);
  begin
    perform public.runa_business_activity(3);
    raise exception 'A member received activity aggregates';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.activity_admin'),true);
  begin
    perform public.runa_business_activity(7);
    raise exception 'An unsupported period was accepted';
  exception when invalid_parameter_value then null;
  end;
  actual := public.runa_business_activity(3);
  if jsonb_array_length(actual->'months')<>3 or jsonb_array_length(public.runa_business_activity()->'months')<>6
    or jsonb_array_length(public.runa_business_activity(12)->'months')<>12 then
    raise exception 'Incorrect period length';
  end if;
  foreach metric in array array['published_courses','published_workbooks','published_learning_materials',
    'members_with_progress','published_audio','scheduled_audio'] loop
    if (actual->>metric)::bigint is distinct from (baseline->>metric)::bigint+1 then
      raise exception 'Incorrect total for %', metric;
    end if;
  end loop;
  if (actual->'months'->2->>'month')::date is distinct from date_trunc('month',now() at time zone 'Europe/Zurich')::date
    or (actual->'months'->2->>'community_posts')::bigint is distinct from (baseline->'months'->2->>'community_posts')::bigint+1
    or (actual->'months'->1->>'community_posts')::bigint is distinct from (baseline->'months'->1->>'community_posts')::bigint+1
    or (actual->'months'->2->>'community_replies')::bigint is distinct from (baseline->'months'->2->>'community_replies')::bigint+1 then
    raise exception 'Visibility or Swiss month boundary was not applied';
  end if;
  if actual::text like '%QA-PRIVATE-ACTIVITY%' or actual::text like '%example.invalid%'
    or actual::text like '%'||current_setting('runa.activity_member')||'%' then
    raise exception 'Activity response leaked source records';
  end if;
end;
$checks$;
reset role;
rollback;
select 'passed' as business_activity_rollback,booking_mode from public.booking_security_settings where id=1;
