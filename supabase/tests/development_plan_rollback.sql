-- Owner-only development plans, progress and source links. Every fixture is rolled back.
begin;
select set_config('runa.goal_test_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
  ('f34da73e-e1e8-48a8-87d4-3f195bbf1bb0','runa-goal-a@example.invalid',now(),false),
  ('33702028-eaa4-4a3f-8e90-cccb67ef8fac','runa-goal-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
  ('f34da73e-e1e8-48a8-87d4-3f195bbf1bb0','member'),
  ('33702028-eaa4-4a3f-8e90-cccb67ef8fac','member');

set local role authenticated;
do $test$
declare
  a text := 'f34da73e-e1e8-48a8-87d4-3f195bbf1bb0';
  b text := '33702028-eaa4-4a3f-8e90-cccb67ef8fac';
  goal uuid := '8684513e-a1e0-4ca3-9722-32b87171f0d0';
  progress_id uuid := 'ed134d7d-ff78-423a-a4ad-27193f3fc2e2';
  result_id uuid;
  today date := (now() at time zone 'Europe/Zurich')::date;
begin
  perform set_config('request.jwt.claim.sub',a,true);
  if public.runa_community_access() is distinct from true then raise exception 'Missing first test member'; end if;
  insert into public.runa_compass_results(slug,source_revision,summary)
  select slug,source_revision,'{"title":"Testauswertung","themes":[],"goals":["Achtsamkeit"],"suggestedGoals":["Ruhe finden"]}'
    from public.runa_compass_publications where slug='natur-kompass' and visible
  returning id into result_id;
  if result_id is null then raise exception 'No accessible compass fixture'; end if;
  insert into public.runa_development_goals(id,title,source_result_id,source_title)
  values(goal,'Achtsamkeit',result_id,'Achtsamkeit');
  insert into public.runa_development_goals(title,source_result_id,source_title)
  values('Achtsamkeit',result_id,'Achtsamkeit') on conflict (user_id,source_result_id,source_title) do nothing;
  if (select count(*) from public.runa_development_goals where source_result_id=result_id)<>1 then
    raise exception 'Repeating an import created a duplicate';
  end if;
  update public.runa_development_goals set title='Meine Achtsamkeit', next_step='Zeit zum Lesen', target_on=today+1,revision=2
  where id=goal and revision=1;
  if not found then raise exception 'The owner could not edit their goal'; end if;
  insert into public.runa_development_check_ins(id,goal_id,recorded_on,progress,note)
  values(progress_id,goal,today,55,'Persönlicher Verlauf nur für das eigene Konto');
  insert into public.runa_development_check_ins(goal_id,recorded_on,progress)
  values(goal,today-2,15);
  if (select progress from public.runa_development_check_ins e where e.goal_id=goal
    order by e.recorded_on desc,e.created_at desc,e.id desc limit 1) is distinct from 55
  then raise exception 'A backdated entry displaced the current progress'; end if;

  begin
    insert into public.runa_development_check_ins(goal_id,recorded_on,progress) values(goal,today+1,20);
    raise exception 'Future progress date was accepted';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',b,true);
  if exists(select 1 from public.runa_development_goals where id=goal)
    or exists(select 1 from public.runa_development_check_ins where id=progress_id) then raise exception 'Cross-account read succeeded'; end if;
  update public.runa_development_goals set title='Andere Person' where id=goal;
  if found then raise exception 'Cross-account update succeeded'; end if;
  delete from public.runa_development_check_ins where id=progress_id;
  if found then raise exception 'Cross-account deletion succeeded'; end if;
  begin
    insert into public.runa_development_check_ins(goal_id,progress,note) values(goal,80,'Anderes Konto');
    raise exception 'Cross-account check-in was accepted';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.runa_development_goals(title,source_result_id,source_title) values('Anderes Konto',result_id,'Anderes Konto');
    raise exception 'A foreign compass result was attached';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.goal_test_admin'),true);
  if public.is_admin() is distinct from true or exists(select 1 from public.runa_development_goals where id=goal)
    or exists(select 1 from public.runa_development_check_ins where id=progress_id) then
    raise exception 'Staff could read a private plan or the admin fixture is missing';
  end if;

  perform set_config('request.jwt.claim.sub',a,true);
  delete from public.runa_compass_results where id=result_id;
  if not exists(select 1 from public.runa_development_goals where id=goal and source_result_id is null and source_title='Achtsamkeit')
    or not exists(select 1 from public.runa_development_check_ins where id=progress_id) then
    raise exception 'Removing the source also erased a personal goal or its history';
  end if;
  delete from public.runa_development_goals where id=goal;
  if exists(select 1 from public.runa_development_check_ins where goal_id=goal) then
    raise exception 'Deleting the goal did not clear the owned progress history';
  end if;
end;
$test$;
reset role;
set local role anon;
do $anonymous$
begin
  if has_table_privilege('public.runa_development_goals','SELECT') or has_table_privilege('public.runa_development_check_ins','SELECT') then
    raise exception 'Anonymous development plan privileges exist';
  end if;
end;
$anonymous$;
reset role;
rollback;
select 'passed' as development_plan_rollback,booking_mode from public.booking_security_settings where id=1;
