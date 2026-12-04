create table public.runa_ai_hub_knowledge (
  id uuid primary key default gen_random_uuid(),
  workspace text not null references public.runa_ai_hub(workspace),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  source text not null default '' check (char_length(source) <= 240),
  category text not null check (category in ('unternehmen','angebote','preise','prozesse','strategie','marketing','dokumente')),
  classification text not null default 'internal' check (classification in ('public','internal','confidential')),
  status text not null default 'draft' check (status in ('draft','active','archived')),
  agents text[] not null default '{}'
    check (cardinality(agents) <= 15 and array_position(agents,null) is null and agents <@ array[
      'leitung','analyse','finanzen','marketing','vertrieb','kundenservice','content','strategie','wettbewerb',
      'organisation','qualitaet','innovation','automatisierung','seo','produkt'
    ]::text[]),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  search_document tsvector generated always as (to_tsvector('german'::regconfig,title || ' ' || body || ' ' || source)) stored,
  check (status <> 'active' or cardinality(agents) > 0)
);
create index runa_ai_knowledge_recent on public.runa_ai_hub_knowledge (workspace,updated_at desc,id);
create index runa_ai_knowledge_search on public.runa_ai_hub_knowledge using gin (search_document);
create index runa_ai_knowledge_agents on public.runa_ai_hub_knowledge using gin (agents) where status = 'active';

alter table public.runa_ai_hub_knowledge enable row level security;
revoke all on public.runa_ai_hub_knowledge from public, anon, authenticated, service_role;
grant select, insert, delete,
  update (title,body,source,category,classification,status,agents,revision,updated_at)
  on public.runa_ai_hub_knowledge to service_role;
notify pgrst, 'reload schema';
