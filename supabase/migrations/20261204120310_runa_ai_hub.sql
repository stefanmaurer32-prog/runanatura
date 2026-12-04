create table public.runa_ai_hub (
  workspace text primary key check (workspace ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  config jsonb not null default '{"agents":{},"providers":[],"changes":[]}'::jsonb check (
    jsonb_typeof(config) = 'object' and config ?& array['agents','providers','changes']
    and jsonb_typeof(config->'agents') = 'object'
    and jsonb_typeof(config->'providers') = 'array'
    and jsonb_typeof(config->'changes') = 'array'
    and octet_length(config::text) <= 3000000
  ),
  revision integer not null default 1 check (revision >= 1)
);

create table public.runa_ai_hub_runs (
  id uuid primary key default gen_random_uuid(),
  workspace text not null references public.runa_ai_hub(workspace),
  provider_id uuid not null,
  provider text not null check (char_length(provider) between 1 and 100),
  model text not null check (char_length(model) between 1 and 180),
  ms integer not null check (ms >= 0),
  cost_usd numeric check (cost_usd >= 0),
  success boolean not null,
  created_at timestamptz not null default now()
);
create index runa_ai_hub_runs_recent on public.runa_ai_hub_runs (workspace,created_at desc);

alter table public.runa_ai_hub enable row level security;
alter table public.runa_ai_hub_runs enable row level security;
revoke all on public.runa_ai_hub, public.runa_ai_hub_runs from public, anon, authenticated, service_role;
grant select, update (config,revision) on public.runa_ai_hub to service_role;
grant select, insert on public.runa_ai_hub_runs to service_role;

insert into public.runa_ai_hub (workspace) values ('runa-natura');
notify pgrst, 'reload schema';
