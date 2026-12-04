-- Existing rows can keep their original metadata. New application writes record the full context.
alter table public.runa_ai_hub_runs
  add column operation text check (operation in ('routing','comparison','knowledge','analyst','task_draft','task_review')),
  add column agent_id text check (agent_id in ('leitung','analyse','finanzen','marketing','vertrieb','kundenservice',
    'content','strategie','wettbewerb','organisation','qualitaet','innovation','automatisierung','seo','produkt')),
  add column data_level text check (data_level in ('public','internal','confidential')),
  add column provider_kind text check (provider_kind in ('local','openrouter','compatible')),
  add column external_approved boolean,
  add column group_id uuid,
  add column attempt integer check (attempt > 0),
  add constraint runa_ai_run_context_check check (
    (operation is null and agent_id is null and data_level is null and provider_kind is null
      and external_approved is null and group_id is null and attempt is null)
    or (operation is not null and data_level is not null and provider_kind is not null
      and external_approved is not null and group_id is not null and attempt is not null
      and external_approved=(provider_kind<>'local')
      and (data_level<>'confidential' or provider_kind='local')
      and (operation in ('routing','comparison') or agent_id is not null)
      and (operation not in ('knowledge','task_draft','task_review') or provider_kind='local'))
  );
create unique index runa_ai_hub_runs_group_attempt on public.runa_ai_hub_runs(workspace,group_id,attempt)
  where group_id is not null;

notify pgrst, 'reload schema';
