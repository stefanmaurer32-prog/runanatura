create table public.runa_ai_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace text not null references public.runa_ai_hub(workspace),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  details text not null default '' check (char_length(details) <= 5000),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  due_on date,
  assignee_id uuid references auth.users(id) on delete set null,
  agent_id text check (agent_id in ('leitung','analyse','finanzen','marketing','vertrieb','kundenservice','content',
    'strategie','wettbewerb','organisation','qualitaet','innovation','automatisierung','seo','produkt')),
  source_key text check (source_key ~ '^business:[a-z-]{1,30}$'),
  status text not null default 'recommendation' check (status in (
    'recommendation','review','planned','in_progress','completed','failed','rejected','archived')),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index runa_ai_tasks_open_source on public.runa_ai_tasks(workspace,source_key)
  where source_key is not null and status in ('recommendation','review','planned','in_progress');
create index runa_ai_tasks_recent on public.runa_ai_tasks(workspace,updated_at desc,id);
create index runa_ai_tasks_assignee on public.runa_ai_tasks(assignee_id);

create table public.runa_ai_task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.runa_ai_tasks(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  event_kind text not null check (event_kind in ('created','edited','transition')),
  from_status text,
  to_status text not null,
  note text not null default '' check (char_length(note) <= 600),
  revision integer not null check (revision > 0),
  created_at timestamptz not null default now(),
  unique(task_id,revision)
);
create index runa_ai_task_events_actor on public.runa_ai_task_events(actor_id);

alter table public.runa_ai_tasks enable row level security;
alter table public.runa_ai_task_events enable row level security;
revoke all on public.runa_ai_tasks, public.runa_ai_task_events from public, anon, authenticated, service_role;
grant select on public.runa_ai_tasks, public.runa_ai_task_events to authenticated;
create policy runa_admin_read_ai_tasks on public.runa_ai_tasks for select to authenticated
  using (workspace = 'runa-natura' and (select public.is_admin()));
create policy runa_admin_read_ai_task_events on public.runa_ai_task_events for select to authenticated
  using ((select public.is_admin()) and exists (
    select 1 from public.runa_ai_tasks task where task.id = task_id and task.workspace = 'runa-natura'
  ));

create function runa_member_access.ai_task_assignees()
returns table (id uuid, label text)
language plpgsql stable security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select u.id,u.email::text from auth.users u
    where u.email_confirmed_at is not null and u.is_anonymous is false and u.email is not null
      and exists (select 1 from public.user_roles r where r.user_id=u.id and r.role in ('admin','superadmin'))
    order by lower(u.email);
end;
$function$;

create function runa_member_access.ai_task_save(
  p_id uuid,p_revision integer,p_title text,p_details text,p_priority text,p_due_on date,
  p_assignee uuid,p_agent text,p_source text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := auth.uid();
  task public.runa_ai_tasks%rowtype;
  new_id uuid;
  title_value text := btrim(p_title);
  details_value text := btrim(coalesce(p_details,''));
begin
  if actor is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if title_value is null or char_length(title_value) not between 1 and 140 or char_length(details_value) > 5000
    or p_priority is null or p_priority not in ('low','normal','high') then
    raise exception 'Invalid task details' using errcode = '22023';
  end if;
  if p_assignee is not null and not exists (select 1 from runa_member_access.ai_task_assignees() a where a.id=p_assignee) then
    raise exception 'Invalid administrator assignment' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.runa_ai_tasks(workspace,title,details,priority,due_on,assignee_id,agent_id,source_key)
    values('runa-natura',title_value,details_value,p_priority,p_due_on,p_assignee,p_agent,p_source)
    on conflict (workspace,source_key)
      where source_key is not null and status in ('recommendation','review','planned','in_progress')
      do nothing
    returning id into new_id;
    if new_id is null then
      select id into new_id from public.runa_ai_tasks
      where workspace='runa-natura' and source_key=p_source and status in ('recommendation','review','planned','in_progress');
      return new_id;
    end if;

    insert into public.runa_ai_task_events(task_id,actor_id,event_kind,to_status,revision)
    values(new_id,actor,'created','recommendation',1);
    return new_id;
  end if;

  select * into task from public.runa_ai_tasks where id=p_id and workspace='runa-natura' for update;
  if not found or task.revision is distinct from p_revision or task.status not in ('recommendation','review') then
    return null;
  end if;
  if (task.title,task.details,task.priority,task.due_on,task.assignee_id,task.agent_id)
      is not distinct from (title_value,details_value,p_priority,p_due_on,p_assignee,p_agent) then
    return task.id;
  end if;
  update public.runa_ai_tasks
  set title=title_value,details=details_value,priority=p_priority,due_on=p_due_on,assignee_id=p_assignee,
    agent_id=p_agent,revision=task.revision+1,updated_at=now()
  where id=task.id;
  insert into public.runa_ai_task_events(task_id,actor_id,event_kind,from_status,to_status,revision)
  values(task.id,actor,'edited',task.status,task.status,task.revision+1);
  return task.id;
end;
$function$;

create function runa_member_access.ai_task_move(p_id uuid,p_revision integer,p_action text,p_note text)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := auth.uid();
  task public.runa_ai_tasks%rowtype;
  target text;
  note_value text := btrim(coalesce(p_note,''));
begin
  if actor is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if char_length(note_value) > 600 then
    raise exception 'Task note too long' using errcode = '22023';
  end if;
  select * into task from public.runa_ai_tasks where id=p_id and workspace='runa-natura' for update;
  if not found or task.revision is distinct from p_revision then
    return false;
  end if;
  target := case
    when p_action='submit' and task.status in ('recommendation','planned','failed') then 'review'
    when p_action='approve' and task.status='review' then 'planned'
    when p_action='reject' and task.status='review' then 'rejected'
    when p_action='revise' and task.status in ('review','rejected') then 'recommendation'
    when p_action='start' and task.status='planned' then 'in_progress'
    when p_action='complete' and task.status='in_progress' then 'completed'
    when p_action='fail' and task.status='in_progress' then 'failed'
    when p_action='archive' and task.status in ('completed','failed','rejected') then 'archived'
    when p_action='restore' and task.status='archived' then 'recommendation'
    else null
  end;
  if target is null then return false; end if;

  update public.runa_ai_tasks set status=target,revision=task.revision+1,updated_at=now() where id=task.id;
  insert into public.runa_ai_task_events(task_id,actor_id,event_kind,from_status,to_status,note,revision)
  values(task.id,actor,'transition',task.status,target,note_value,task.revision+1);
  return true;
end;
$function$;

revoke all on function runa_member_access.ai_task_assignees(),runa_member_access.ai_task_save(uuid,integer,text,text,text,date,uuid,text,text),
  runa_member_access.ai_task_move(uuid,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function runa_member_access.ai_task_assignees(),runa_member_access.ai_task_save(uuid,integer,text,text,text,date,uuid,text,text),
  runa_member_access.ai_task_move(uuid,integer,text,text) to authenticated;

create function public.runa_ai_task_assignees()
returns table (id uuid, label text)
language sql stable security invoker
set search_path = ''
as $function$
  select * from runa_member_access.ai_task_assignees();
$function$;

create function public.runa_ai_task_save(
  p_id uuid,p_revision integer,p_title text,p_details text,p_priority text,p_due_on date,
  p_assignee uuid,p_agent text,p_source text default null
)
returns uuid
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.ai_task_save(p_id,p_revision,p_title,p_details,p_priority,p_due_on,p_assignee,p_agent,p_source);
$function$;

create function public.runa_ai_task_move(p_id uuid,p_revision integer,p_action text,p_note text default null)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.ai_task_move(p_id,p_revision,p_action,p_note);
$function$;

revoke all on function public.runa_ai_task_assignees(),public.runa_ai_task_save(uuid,integer,text,text,text,date,uuid,text,text),
  public.runa_ai_task_move(uuid,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.runa_ai_task_assignees(),public.runa_ai_task_save(uuid,integer,text,text,text,date,uuid,text,text),
  public.runa_ai_task_move(uuid,integer,text,text) to authenticated;
notify pgrst, 'reload schema';
