create table public.runa_ai_task_reviews (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.runa_ai_tasks(id) on delete restrict,
  task_revision integer not null check (task_revision > 0),
  hub_revision integer not null check (hub_revision > 0),
  actor_id uuid references auth.users(id) on delete set null,
  author_agent text not null,
  reviewer_agent text not null check (reviewer_agent <> author_agent),
  status text not null default 'running' check (status in ('running','completed','failed')),
  proposal text check (char_length(proposal) between 1 and 12000),
  review text check (char_length(review) between 1 and 12000),
  failure text check (failure in ('changed','draft_failed','review_failed','expired')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '2 minutes'),
  finished_at timestamptz,
  check (
    (status='running' and finished_at is null and proposal is null and review is null and failure is null)
    or (status='completed' and finished_at is not null and proposal is not null and review is not null and failure is null)
    or (status='failed' and finished_at is not null and review is null and failure is not null
      and (proposal is null or failure='review_failed'))
  )
);
create unique index runa_one_running_task_review on public.runa_ai_task_reviews(task_id) where status='running';
create index runa_ai_task_reviews_recent on public.runa_ai_task_reviews(task_id,started_at desc,id);
create index runa_ai_task_reviews_actor on public.runa_ai_task_reviews(actor_id);

alter table public.runa_ai_task_reviews enable row level security;
revoke all on public.runa_ai_task_reviews from public, anon, authenticated, service_role;
grant select on public.runa_ai_task_reviews to authenticated;
create policy runa_admin_read_task_reviews on public.runa_ai_task_reviews for select to authenticated
  using ((select public.is_admin()) and exists (
    select 1 from public.runa_ai_tasks t where t.id=task_id and t.workspace='runa-natura'
  ));

-- These functions are called by the server after checking the signed-in administrator.
-- The service credential is required so a browser cannot fabricate agent reports.
create schema runa_ai_task_internal;
revoke all on schema runa_ai_task_internal from public, anon, authenticated, service_role;
grant usage on schema runa_ai_task_internal to service_role;

create function runa_ai_task_internal.is_current_admin(p_actor uuid)
returns boolean
language sql stable security invoker
set search_path = ''
as $function$
  select exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=p_actor and r.role in ('admin','superadmin')
      and u.email_confirmed_at is not null and u.is_anonymous is false
  );
$function$;
revoke all on function runa_ai_task_internal.is_current_admin(uuid) from public, anon, authenticated, service_role;

create function runa_ai_task_internal.start_review(
  p_actor uuid,p_task uuid,p_task_revision integer,p_hub_revision integer,p_reviewer text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  task public.runa_ai_tasks%rowtype;
  hub public.runa_ai_hub%rowtype;
  run_id uuid;
  lease_deadline timestamptz;
begin
  if not runa_ai_task_internal.is_current_admin(p_actor) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into task from public.runa_ai_tasks where id=p_task and workspace='runa-natura' for update;
  if not found or task.status<>'in_progress' or task.revision is distinct from p_task_revision then
    return jsonb_build_object('status','changed');
  end if;
  select * into hub from public.runa_ai_hub where workspace=task.workspace for share;
  if hub.revision is distinct from p_hub_revision then return jsonb_build_object('status','changed'); end if;
  if task.agent_id is null or p_reviewer is null or p_reviewer=task.agent_id
    or hub.config->'agents'->task.agent_id->'enabled' is distinct from 'true'::jsonb
    or hub.config->'agents'->p_reviewer->'enabled' is distinct from 'true'::jsonb then
    return jsonb_build_object('status','ineligible');
  end if;

  update public.runa_ai_task_reviews set status='failed',failure='expired',finished_at=now()
  where task_id=task.id and status='running' and expires_at<=now();
  if exists(select 1 from public.runa_ai_task_reviews where task_id=task.id and status='running') then
    return jsonb_build_object('status','busy');
  end if;
  insert into public.runa_ai_task_reviews(task_id,task_revision,hub_revision,actor_id,author_agent,reviewer_agent)
  values(task.id,task.revision,hub.revision,p_actor,task.agent_id,p_reviewer)
  returning id,expires_at into run_id,lease_deadline;
  return jsonb_build_object('status','started','id',run_id,'deadline',lease_deadline);
end;
$function$;

create function runa_ai_task_internal.finish_review(
  p_actor uuid,p_run uuid,p_failure text,p_proposal text,p_review text
)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  task public.runa_ai_tasks%rowtype;
  run public.runa_ai_task_reviews%rowtype;
  current_hub_revision integer;
  failure_code text := p_failure;
begin
  if not runa_ai_task_internal.is_current_admin(p_actor) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into run from public.runa_ai_task_reviews where id=p_run and actor_id=p_actor;
  if not found then return 'unavailable'; end if;
  -- Use the same lock order as start_review: task, configuration, run.
  select * into task from public.runa_ai_tasks where id=run.task_id and workspace='runa-natura' for update;
  if not found then return 'unavailable'; end if;
  select revision into current_hub_revision from public.runa_ai_hub where workspace=task.workspace for share;
  select * into run from public.runa_ai_task_reviews where id=p_run and actor_id=p_actor for update;
  if not found or run.status<>'running' then return 'unavailable'; end if;

  if run.expires_at<=now() then failure_code := 'expired';
  elsif task.revision<>run.task_revision or task.status<>'in_progress' or current_hub_revision is distinct from run.hub_revision then
    failure_code := 'changed';
  end if;
  if failure_code is not null and failure_code not in ('changed','draft_failed','review_failed','expired') then
    raise exception 'Invalid review failure' using errcode = '22023';
  end if;

  if failure_code is null then
    update public.runa_ai_task_reviews
    set status='completed',proposal=p_proposal,review=p_review,finished_at=now() where id=run.id;
    return 'completed';
  end if;
  update public.runa_ai_task_reviews
  set status='failed',failure=failure_code,finished_at=now(),
      proposal=case when failure_code='review_failed' then p_proposal else null end
  where id=run.id;
  return failure_code;
end;
$function$;

revoke all on function runa_ai_task_internal.start_review(uuid,uuid,integer,integer,text),
  runa_ai_task_internal.finish_review(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function runa_ai_task_internal.start_review(uuid,uuid,integer,integer,text),
  runa_ai_task_internal.finish_review(uuid,uuid,text,text,text) to service_role;

create function public.runa_ai_start_task_review(p_actor uuid,p_task uuid,p_task_revision integer,p_hub_revision integer,p_reviewer text)
returns jsonb
language sql security invoker
set search_path = ''
as $function$
  select runa_ai_task_internal.start_review(p_actor,p_task,p_task_revision,p_hub_revision,p_reviewer);
$function$;

create function public.runa_ai_finish_task_review(p_actor uuid,p_run uuid,p_failure text,p_proposal text,p_review text)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_ai_task_internal.finish_review(p_actor,p_run,p_failure,p_proposal,p_review);
$function$;

revoke all on function public.runa_ai_start_task_review(uuid,uuid,integer,integer,text),
  public.runa_ai_finish_task_review(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.runa_ai_start_task_review(uuid,uuid,integer,integer,text),
  public.runa_ai_finish_task_review(uuid,uuid,text,text,text) to service_role;
notify pgrst, 'reload schema';
