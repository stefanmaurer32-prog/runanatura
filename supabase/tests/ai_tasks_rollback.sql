-- Synthetic tasks, workspace and role settings are discarded at rollback.
begin;
select set_config('runa.tasks_admin',(select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true);
select set_config('runa.tasks_member',(select user_id::text from public.user_roles where role='member' limit 1),true);
insert into public.runa_ai_hub(workspace) values ('rollback-ai-task-test');
with other as (
  insert into public.runa_ai_tasks(workspace,title) values('rollback-ai-task-test','Fremder Bereich') returning id
)
select set_config('runa.tasks_other',id::text,true) from other;

set local role authenticated;
do $admin$
declare
  actor uuid := current_setting('runa.tasks_admin')::uuid;
  member_id uuid := current_setting('runa.tasks_member')::uuid;
  task_id_v uuid;
  duplicate uuid;
  replacement uuid;
begin
  if has_table_privilege('anon','public.runa_ai_tasks','SELECT')
    or has_function_privilege('anon','public.runa_ai_task_assignees()','EXECUTE')
    or has_function_privilege('anon','public.runa_ai_task_move(uuid,integer,text,text)','EXECUTE')
    or has_table_privilege('authenticated','public.runa_ai_tasks','UPDATE')
    or has_table_privilege('authenticated','public.runa_ai_task_events','INSERT') then
    raise exception 'Task privileges allow direct changes or unauthenticated access';
  end if;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  if not exists(select 1 from public.runa_ai_task_assignees() a where a.id=actor)
    or exists(select 1 from public.runa_ai_task_assignees() a where a.id=member_id) then
    raise exception 'Assignable accounts are not limited to admins';
  end if;
  begin
    perform public.runa_ai_task_save(null,null,'Ungültige Zuweisung','','normal',null,member_id,'analyse');
    raise exception 'Member accepted as responsible administrator';
  exception when invalid_parameter_value then null;
  end;
  if exists(select 1 from public.runa_ai_tasks t where t.id=current_setting('runa.tasks_other')::uuid)
    or public.runa_ai_task_move(current_setting('runa.tasks_other')::uuid,1,'submit') then
    raise exception 'Cross-workspace query or action was accepted';
  end if;

  task_id_v := public.runa_ai_task_save(null,null,'Offene Bestellanfragen','Synthetischer Hinweis','normal',current_date,
        actor,'analyse','business:rollback');
  duplicate := public.runa_ai_task_save(null,null,'Erneute Übernahme','','normal',null,null,'analyse','business:rollback');
  if task_id_v is null or task_id_v is distinct from duplicate or
    (select count(*) from public.runa_ai_task_events e where e.task_id=task_id_v)<>1 then
    raise exception 'Repeated finding created another task or event';
  end if;
  if public.runa_ai_task_move(task_id_v,1,'start') or public.runa_ai_task_move(task_id_v,1,'approve')
    or public.runa_ai_task_move(task_id_v,1,'complete') then raise exception 'Task could bypass manual approval'; end if;
  if public.runa_ai_task_save(task_id_v,1,'Prüfung offener Bestellanfragen','Prüfen','high',current_date,actor,'analyse') is distinct from task_id_v then
    raise exception 'Task edit failed'; end if;
  if public.runa_ai_task_move(task_id_v,1,'submit') then raise exception 'Stale revision was accepted'; end if;
  if not public.runa_ai_task_move(task_id_v,2,'submit') then raise exception 'Submission failed'; end if;
  if not public.runa_ai_task_move(task_id_v,3,'approve','Freigegeben im Test') then raise exception 'Approval failed'; end if;
  if public.runa_ai_task_save(task_id_v,4,'Versuchte Änderung nach Freigabe','','normal',null,null,null) is not null then
    raise exception 'Approved scope could be edited'; end if;
  if not public.runa_ai_task_move(task_id_v,4,'start') then raise exception 'Starting approved task failed'; end if;
  if not public.runa_ai_task_move(task_id_v,5,'fail','Fehler für Rollback') then raise exception 'Storing failure failed'; end if;
  if not public.runa_ai_task_move(task_id_v,6,'submit') then raise exception 'Resubmitting failed task failed'; end if;
  if not public.runa_ai_task_move(task_id_v,7,'reject','Zuerst klären') then raise exception 'Rejection failed'; end if;
  if not public.runa_ai_task_move(task_id_v,8,'revise') then raise exception 'Revising rejected task failed'; end if;
  if not public.runa_ai_task_move(task_id_v,9,'submit') then raise exception 'Resubmission failed'; end if;
  if not public.runa_ai_task_move(task_id_v,10,'approve') then raise exception 'Second approval failed'; end if;
  if not public.runa_ai_task_move(task_id_v,11,'start') then raise exception 'Second start failed'; end if;
  if not public.runa_ai_task_move(task_id_v,12,'complete') then raise exception 'Completion failed'; end if;
  if not public.runa_ai_task_move(task_id_v,13,'archive') then raise exception 'Archiving failed'; end if;
  if not public.runa_ai_task_move(task_id_v,14,'restore') then raise exception 'Restore failed'; end if;
  if not exists(select 1 from public.runa_ai_tasks t where t.id=task_id_v and t.status='recommendation' and t.revision=15
     and t.assignee_id=actor and t.agent_id='analyse' and t.priority='high') then
    raise exception 'Restored task kept an invalid state or lost metadata'; end if;
  if (select count(*) from public.runa_ai_task_events e where e.task_id=task_id_v)<>15
    or not exists(select 1 from public.runa_ai_task_events e where e.task_id=task_id_v and e.actor_id=actor
         and e.from_status='review' and e.to_status='planned' and e.note='Freigegeben im Test') then
    raise exception 'Workflow and history were not written atomically'; end if;

  -- A completed finding may recur, but a second active copy is prevented.
  if not public.runa_ai_task_move(task_id_v,15,'submit') then raise exception 'Final submission failed'; end if;
  if not public.runa_ai_task_move(task_id_v,16,'reject') then raise exception 'Final rejection failed'; end if;
  replacement := public.runa_ai_task_save(null,null,'Erneuter offener Hinweis','','normal',null,null,'analyse','business:rollback');
  if replacement is null or replacement=task_id_v then raise exception 'Resolved finding could not recur'; end if;
  begin
    perform public.runa_ai_task_move(task_id_v,17,'revise');
    raise exception 'Re-opening produced two active copies';
  exception when unique_violation then null;
  end;
  if not exists(select 1 from public.runa_ai_tasks t where t.id=task_id_v and t.status='rejected' and t.revision=17) then
    raise exception 'Failed transition left a partial write'; end if;

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  if exists(select 1 from public.runa_ai_tasks t where t.id=task_id_v)
    or exists(select 1 from public.runa_ai_task_events e where e.task_id=task_id_v) then
    raise exception 'Member received private tasks or history';
  end if;
  begin
    perform public.runa_ai_task_move(task_id_v,17,'archive');
    raise exception 'Member could move a task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_ai_task_save(null,null,'Mitglied','','normal',null,null,null);
    raise exception 'Member could create a task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_ai_task_assignees();
    raise exception 'Member could read the assignable admins';
  exception when insufficient_privilege then null;
  end;
end;
$admin$;
reset role;
rollback;
select 'passed' as ai_tasks_rollback,booking_mode from public.booking_security_settings where id=1;
