begin;

do $fixtures$
declare
  editor_id uuid := gen_random_uuid();
  reader_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
begin
  if has_table_privilege('anon','public.runa_development_tasks','select')
    or has_column_privilege('authenticated','public.runa_development_tasks','user_id','insert')
    or has_column_privilege('authenticated','public.runa_development_tasks','goal_id','update')
    or has_column_privilege('authenticated','public.runa_development_goals','learning_slug','update') then
    raise exception 'Task ownership or learning links can be changed outside their intended scope';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (editor_id,editor_id||'@example.invalid',now(),false),
    (reader_id,reader_id||'@example.invalid',now(),false),
    (other_id,other_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (editor_id,'admin'),(reader_id,'member'),(other_id,'member');
  perform set_config('runa.learning_editor',editor_id::text,true);
  perform set_config('runa.learning_reader',reader_id::text,true);
  perform set_config('runa.learning_other',other_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  editor_id uuid := current_setting('runa.learning_editor')::uuid;
  reader_id uuid := current_setting('runa.learning_reader')::uuid;
  other_id uuid := current_setting('runa.learning_other')::uuid;
  course text := gen_random_uuid()::text;
  locked_course text := gen_random_uuid()::text;
  goal uuid := gen_random_uuid();
  standalone uuid := gen_random_uuid();
  task uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Zurich')::date;
begin
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  insert into public.runa_course_drafts(slug,title,body) values
    (course,'Verfügbarer Lerninhalt','Lerntext'),(locked_course,'Gesperrter Lerninhalt','Lerntext');
  insert into public.runa_course_access_settings(slug,price_rappen) values(locked_course,1500);
  if not public.runa_set_course_publication(course,1,true) then raise exception 'Course release failed'; end if;
  if not public.runa_set_course_publication(locked_course,1,true) then raise exception 'Locked course release failed'; end if;

  perform set_config('request.jwt.claim.sub',reader_id::text,true);
  begin
    insert into public.runa_development_goals(title,learning_slug) values('Unerlaubtes Ziel',locked_course);
    raise exception 'A locked learning item could be linked';
  exception when insufficient_privilege then null;
  end;
  insert into public.runa_development_goals(id,title,next_step,target_on,learning_slug)
    values(goal,'Mein Lernziel','Die erste Übung ausprobieren',today+7,course);
  insert into public.runa_development_goals(id,title) values(standalone,'Persönliches Ziel ohne Kurs');
  insert into public.runa_development_tasks(id,goal_id,title,due_on)
    values(task,goal,'Übung am Morgen',today+1);
  insert into public.runa_development_tasks(id,goal_id,title,due_on)
    values(task,goal,'Übung am Morgen',today+1) on conflict (id) do nothing;
  if (select count(*) from public.runa_development_tasks t where t.goal_id=goal and t.user_id=reader_id) <> 1 then
    raise exception 'Task was duplicated or not owned by the reader';
  end if;
  update public.runa_development_tasks set title='Übung am Abend',due_on=today+2,revision=2
    where id=task and revision=1;
  if not found then raise exception 'The owner could not edit their task'; end if;
  update public.runa_development_tasks set completed=true,revision=3 where id=task and revision=2;
  if not found then raise exception 'The owner could not complete their task'; end if;
  update public.runa_development_tasks set completed=false,revision=4 where id=task and revision=3;
  if not found then raise exception 'The owner could not reopen their task'; end if;
  insert into public.runa_development_check_ins(goal_id,recorded_on,progress,note)
    values(goal,today,40,'Mein privater Fortschritt');

  perform set_config('request.jwt.claim.sub',other_id::text,true);
  if exists(select 1 from public.runa_development_tasks where id=task)
    or exists(select 1 from public.runa_development_goals where id=goal) then raise exception 'A second member could read private planning'; end if;
  update public.runa_development_tasks set completed=true where id=task;
  if found then raise exception 'Another member edited a task'; end if;
  delete from public.runa_development_tasks where id=task;
  if found then raise exception 'Another member removed a task'; end if;
  begin
    insert into public.runa_development_tasks(goal_id,title) values(goal,'Fremde Aufgabe');
    raise exception 'Another member added a task to a foreign goal';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;

  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  if exists(select 1 from public.runa_development_tasks where id=task)
    or exists(select 1 from public.runa_development_goals where id=goal) then raise exception 'Admin could read private planning'; end if;
  if not public.runa_set_course_publication(course,2,false) then raise exception 'Course withdrawal failed'; end if;

  perform set_config('request.jwt.claim.sub',reader_id::text,true);
  begin
    insert into public.runa_development_goals(title,learning_slug) values('Zu spät verknüpft',course);
    raise exception 'A withdrawn learning item could still be linked';
  exception when insufficient_privilege then null;
  end;
  if not exists(select 1 from public.runa_development_goals g where g.id=goal and g.learning_slug=course)
    or not exists(select 1 from public.runa_development_tasks t where t.id=task and not t.completed and t.title='Übung am Abend')
    or not exists(select 1 from public.runa_development_check_ins c where c.goal_id=goal and c.progress=40) then
    raise exception 'Withdrawing the course removed personal goals or progress';
  end if;
  delete from public.runa_development_goals where id=goal;
  if exists(select 1 from public.runa_development_tasks where goal_id=goal)
    or exists(select 1 from public.runa_development_check_ins where goal_id=goal)
    or not exists(select 1 from public.runa_development_goals where id=standalone) then
    raise exception 'Deleting a goal did not remove only its own tasks and progress';
  end if;
end;
$verify$;
select 'Learning links, task ownership, lifecycle, withdrawal and existing progress passed' as result;
rollback;
