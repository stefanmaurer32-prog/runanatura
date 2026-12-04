create table public.runa_ai_agent_schedules (
  workspace text not null references public.runa_ai_hub(workspace),
  agent_id text not null check (agent_id in ('leitung','analyse','finanzen','marketing','vertrieb',
    'kundenservice','content','strategie','wettbewerb','organisation','qualitaet','innovation','automatisierung','seo','produkt')),
  cadence text not null check (cadence in ('daily','weekly','monthly','quarterly')),
  anchor_on date not null,
  next_on date not null check (next_on>=anchor_on),
  active boolean not null default true,
  last_due_on date,
  last_task_id uuid references public.runa_ai_tasks(id) on delete restrict,
  revision integer not null default 1 check (revision>0),
  primary key (workspace,agent_id),
  check ((last_task_id is null)=(last_due_on is null))
);
create index runa_ai_agent_schedules_task on public.runa_ai_agent_schedules(last_task_id) where last_task_id is not null;
alter table public.runa_ai_agent_schedules enable row level security;
revoke all on public.runa_ai_agent_schedules from public,anon,authenticated,service_role;
grant select on public.runa_ai_agent_schedules to authenticated;

create function runa_member_access.can_manage_ai_schedules()
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select public.is_admin() is true and exists (
    select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
  );
$function$;
revoke all on function runa_member_access.can_manage_ai_schedules() from public,anon,authenticated,service_role;
grant execute on function runa_member_access.can_manage_ai_schedules() to authenticated;

create policy runa_admin_read_ai_schedules on public.runa_ai_agent_schedules for select to authenticated
  using (workspace='runa-natura' and (select runa_member_access.can_manage_ai_schedules()));

-- Keep the original date as the anchor so a short month does not shift later dates.
create function runa_member_access.next_ai_schedule_date(p_anchor date,p_cadence text,p_today date)
returns date
language plpgsql immutable security invoker
set search_path = ''
as $function$
declare
  months_per_occurrence integer;
  elapsed_months integer;
  offset_months integer;
  candidate date;
begin
  if p_today<p_anchor then return p_anchor; end if;
  case p_cadence
    when 'daily' then return p_today+1;
    when 'weekly' then return p_anchor+(((p_today-p_anchor)/7+1)*7);
    when 'monthly' then months_per_occurrence := 1;
    when 'quarterly' then months_per_occurrence := 3;
    else raise exception 'Unsupported recurrence' using errcode='22023';
  end case;
  elapsed_months := (extract(year from p_today)::integer-extract(year from p_anchor)::integer)*12
    + extract(month from p_today)::integer-extract(month from p_anchor)::integer;
  offset_months := (elapsed_months/months_per_occurrence)*months_per_occurrence;
  candidate := (p_anchor+make_interval(months=>offset_months))::date;
  if candidate>p_today then return candidate; end if;
  return (p_anchor+make_interval(months=>offset_months+months_per_occurrence))::date;
end;
$function$;
revoke all on function runa_member_access.next_ai_schedule_date(date,text,date) from public,anon,authenticated,service_role;

create function runa_member_access.set_ai_schedule(p_agent text,p_revision integer,p_hub_revision integer,p_start date)
returns text
language plpgsql security definer
set search_path = ''
as $function$
declare
  agent jsonb;
  configured_cadence text;
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
begin
  if not runa_member_access.can_manage_ai_schedules() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_start is null then
    update public.runa_ai_agent_schedules set active=false,revision=revision+1
    where workspace='runa-natura' and agent_id=p_agent and revision=p_revision and active;
    return case when found then 'paused' else 'changed' end;
  end if;
  if not isfinite(p_start) or p_start<today or p_start>date '9999-12-31' then return 'invalid'; end if;

  select config->'agents'->p_agent into agent from public.runa_ai_hub
  where workspace='runa-natura' and revision=p_hub_revision for share;
  if not found then return 'changed'; end if;
  configured_cadence := agent->>'cadence';
  if agent->'enabled' is distinct from 'true'::jsonb or configured_cadence is null
    or configured_cadence not in ('daily','weekly','monthly','quarterly') then return 'agent'; end if;

  if p_revision=0 then
    insert into public.runa_ai_agent_schedules(workspace,agent_id,cadence,anchor_on,next_on)
    values('runa-natura',p_agent,configured_cadence,p_start,p_start) on conflict (workspace,agent_id) do nothing;
    return case when found then 'saved' else 'changed' end;
  end if;
  update public.runa_ai_agent_schedules
  set cadence=configured_cadence,
      anchor_on=case when cadence=configured_cadence and next_on=p_start then anchor_on else p_start end,
      next_on=p_start,active=true,revision=revision+1
  where workspace='runa-natura' and agent_id=p_agent and revision=p_revision
    and (last_due_on is null or p_start>last_due_on);
  if found then return 'saved'; end if;
  if exists(select 1 from public.runa_ai_agent_schedules where workspace='runa-natura' and agent_id=p_agent
    and revision=p_revision and p_start<=last_due_on) then return 'already_taken'; end if;
  return 'changed';
end;
$function$;

create function runa_member_access.take_ai_schedule(p_agent text,p_revision integer,p_hub_revision integer)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  agent jsonb;
  schedule public.runa_ai_agent_schedules%rowtype;
  today date := (statement_timestamp() at time zone 'Europe/Zurich')::date;
  task_id uuid;
begin
  if not runa_member_access.can_manage_ai_schedules() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  select config->'agents'->p_agent into agent from public.runa_ai_hub
  where workspace='runa-natura' and revision=p_hub_revision for share;
  if not found then return jsonb_build_object('status','changed'); end if;

  select * into schedule from public.runa_ai_agent_schedules
  where workspace='runa-natura' and agent_id=p_agent for update;
  if not found or schedule.revision is distinct from p_revision or not schedule.active then
    return jsonb_build_object('status','changed');
  end if;
  if agent->'enabled' is distinct from 'true'::jsonb or schedule.cadence is distinct from agent->>'cadence' then
    return jsonb_build_object('status','agent');
  end if;
  if schedule.next_on>today then return jsonb_build_object('status','not_due'); end if;

  task_id := runa_member_access.ai_task_save(null,null,
    left('Wiederkehrende Aufgabe · '||coalesce(nullif(btrim(agent->>'name'),''),p_agent),140),
    coalesce(agent->>'mission',''),'normal',schedule.next_on,null,p_agent,null);
  if task_id is null then raise exception 'Task creation failed'; end if;

  update public.runa_ai_agent_schedules
  set last_task_id=task_id,last_due_on=schedule.next_on,
      next_on=runa_member_access.next_ai_schedule_date(schedule.anchor_on,schedule.cadence,today),
      revision=schedule.revision+1
  where workspace=schedule.workspace and agent_id=schedule.agent_id;
  return jsonb_build_object('status','taken','task_id',task_id);
end;
$function$;

revoke all on function runa_member_access.set_ai_schedule(text,integer,integer,date),
  runa_member_access.take_ai_schedule(text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function runa_member_access.set_ai_schedule(text,integer,integer,date),
  runa_member_access.take_ai_schedule(text,integer,integer) to authenticated;

create function public.runa_ai_set_schedule(p_agent text,p_revision integer,p_hub_revision integer,p_start date)
returns text
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.set_ai_schedule(p_agent,p_revision,p_hub_revision,p_start);
$function$;
create function public.runa_ai_take_schedule(p_agent text,p_revision integer,p_hub_revision integer)
returns jsonb
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.take_ai_schedule(p_agent,p_revision,p_hub_revision);
$function$;
revoke all on function public.runa_ai_set_schedule(text,integer,integer,date),
  public.runa_ai_take_schedule(text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_ai_set_schedule(text,integer,integer,date),
  public.runa_ai_take_schedule(text,integer,integer) to authenticated;
notify pgrst, 'reload schema';
