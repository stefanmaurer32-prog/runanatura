create table public.runa_compass_drafts (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  definition jsonb not null check (jsonb_typeof(definition)='object' and octet_length(definition::text)<=150000),
  audience text not null default 'public' check (audience in ('public','members','package')),
  package_id uuid references public.runa_membership_packages(id),
  in_navigation boolean not null default false,
  on_home boolean not null default false,
  revision integer not null default 1 check (revision>0),
  check ((audience='package')=(package_id is not null))
);
create table public.runa_compass_publications (
  slug text primary key references public.runa_compass_drafts(slug) on delete cascade,
  definition jsonb not null check (jsonb_typeof(definition)='object' and octet_length(definition::text)<=150000),
  audience text not null check (audience in ('public','members','package')),
  package_id uuid references public.runa_membership_packages(id),
  in_navigation boolean not null,
  on_home boolean not null,
  visible boolean not null default true,
  source_revision integer not null,
  check ((audience='package')=(package_id is not null))
);
alter table public.runa_compass_drafts enable row level security;
alter table public.runa_compass_publications enable row level security;
revoke all on public.runa_compass_drafts,public.runa_compass_publications from public,anon,authenticated;
grant select,insert on public.runa_compass_drafts,public.runa_compass_publications to authenticated;
grant update (definition,audience,package_id,in_navigation,on_home,revision) on public.runa_compass_drafts to authenticated;
grant update (definition,audience,package_id,in_navigation,on_home,visible,source_revision) on public.runa_compass_publications to authenticated;
grant select on public.runa_compass_publications to anon;

create policy runa_compass_drafts_admin on public.runa_compass_drafts for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
create policy runa_compass_publications_admin on public.runa_compass_publications for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
create policy runa_compass_public_access on public.runa_compass_publications for select to anon,authenticated
using (visible and audience='public');
create policy runa_compass_member_access on public.runa_compass_publications for select to authenticated
using (visible and (select public.runa_community_access()) and (audience='members' or (
  audience='package' and exists (
    select 1 from public.runa_membership_assignments a
    where a.package_id=runa_compass_publications.package_id and a.user_id=(select auth.uid())
    and a.revoked_at is null and a.starts_at<=now() and (a.expires_at is null or a.expires_at>now())
  )
)));

create function public.runa_publish_compass(p_slug text,p_revision integer,p_visible boolean)
returns boolean
language plpgsql security invoker
set search_path=''
as $function$
declare draft public.runa_compass_drafts%rowtype;
begin
  if public.is_admin() is distinct from true or p_visible is null then return false; end if;
  select * into draft from public.runa_compass_drafts where slug=p_slug and revision=p_revision for update;
  if not found then return false; end if;
  if not p_visible then
    update public.runa_compass_publications set visible=false where slug=p_slug and visible;
    return found;
  end if;
  insert into public.runa_compass_publications(slug,definition,audience,package_id,in_navigation,on_home,source_revision)
  values(draft.slug,draft.definition,draft.audience,draft.package_id,draft.in_navigation,draft.on_home,draft.revision)
  on conflict(slug) do update set definition=excluded.definition,audience=excluded.audience,package_id=excluded.package_id,
    in_navigation=excluded.in_navigation,on_home=excluded.on_home,visible=true,source_revision=excluded.source_revision;
  return true;
end;
$function$;
revoke all on function public.runa_publish_compass(text,integer,boolean) from public,anon,authenticated;
grant execute on function public.runa_publish_compass(text,integer,boolean) to authenticated;

insert into public.runa_compass_drafts(slug,definition,in_navigation,on_home)
values('natur-kompass',$seed${"title":"Runa Natur Kompass","subtitle":"Raum für deine persönliche Orientierung","intro":"Wähle bei jeder Frage, was dir im Moment am nächsten liegt. Deine Antworten ergeben einen Impuls für deinen nächsten Schritt.","closing":"Nimm dir mit, was dich anspricht. Was möchtest du in deinem Alltag ausprobieren?","image":"","button":"Kompass starten","resultLimit":3,"themes":[{"id":"ruhe","title":"Dein Weg führt zur inneren Ruhe","description":"Du wünschst dir Raum zum Durchatmen und Ankommen. Ein kurzer Moment für dich kann ein Anfang sein.","prompt":"Lass deine Schultern sinken und nimm drei Atemzüge wahr. Spüre, wie sich deine Füsse am Boden anfühlen.","enabled":true,"image":""},{"id":"klarheit","title":"Dein Weg führt zu mehr Klarheit","description":"Du möchtest besser erkennen, was dir wichtig ist und wohin dein nächster Schritt führen könnte.","prompt":"Frag dich, welchen kleinen Schritt du dir heute zutraust. Schreib deine Antwort auf.","enabled":true,"image":""},{"id":"wachstum","title":"Dein Weg führt zum Wachstum","description":"Du hast Lust, Neues auszuprobieren und dich mit anderen auszutauschen. Dafür darfst du dir Zeit lassen.","prompt":"Denk an etwas, das dich neugierig macht. Welche kleine Gelegenheit zum Ausprobieren kannst du dir diese Woche schaffen?","enabled":true,"image":""},{"id":"natur","title":"Dein Weg führt zurück zur Natur","description":"Zeit draussen kann dir helfen, im Alltag wieder bewusster wahrzunehmen, was dich umgibt.","prompt":"Bleib auf deinem nächsten Weg kurz stehen. Welches Geräusch, welche Farbe und welche Bewegung fallen dir auf?","enabled":true,"image":""}],"goals":[],"questions":[{"id":"frage-1","title":"Wie fühlst du dich momentan?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-1-ruhe","label":"Ich sehne mich nach etwas mehr Ruhe.","topicId":"ruhe","points":1,"image":""},{"id":"frage-1-klarheit","label":"Ich suche Orientierung.","topicId":"klarheit","points":1,"image":""},{"id":"frage-1-wachstum","label":"Ich möchte mich weiterentwickeln.","topicId":"wachstum","points":1,"image":""},{"id":"frage-1-natur","label":"Ich möchte mich mehr mit der Natur verbinden.","topicId":"natur","points":1,"image":""}],"when":null},{"id":"frage-2","title":"Was fehlt dir gerade am meisten?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-2-ruhe","label":"Zeit für mich.","topicId":"ruhe","points":1,"image":""},{"id":"frage-2-klarheit","label":"Klarheit bei Entscheidungen.","topicId":"klarheit","points":1,"image":""},{"id":"frage-2-wachstum","label":"Neue Erfahrungen.","topicId":"wachstum","points":1,"image":""},{"id":"frage-2-natur","label":"Zeit draussen.","topicId":"natur","points":1,"image":""}],"when":null},{"id":"frage-3","title":"Was würde dir besonders guttun?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-3-ruhe","label":"Ein Moment für Entspannung und Achtsamkeit.","topicId":"ruhe","points":1,"image":""},{"id":"frage-3-klarheit","label":"Ein persönliches Gespräch.","topicId":"klarheit","points":1,"image":""},{"id":"frage-3-wachstum","label":"Austausch mit anderen.","topicId":"wachstum","points":1,"image":""},{"id":"frage-3-natur","label":"Ein Erlebnis in der Natur.","topicId":"natur","points":1,"image":""}],"when":null},{"id":"frage-4","title":"Was möchtest du verändern?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-4-ruhe","label":"Ich möchte weniger Stress im Alltag.","topicId":"ruhe","points":1,"image":""},{"id":"frage-4-klarheit","label":"Ich möchte meinen eigenen Weg besser erkennen.","topicId":"klarheit","points":1,"image":""},{"id":"frage-4-wachstum","label":"Ich möchte mehr Vertrauen in mich selbst entwickeln.","topicId":"wachstum","points":1,"image":""},{"id":"frage-4-natur","label":"Ich möchte bewusster und naturverbundener leben.","topicId":"natur","points":1,"image":""}],"when":null},{"id":"frage-5","title":"Was spricht dich spontan an?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-5-ruhe","label":"Meditation und Stille.","topicId":"ruhe","points":1,"image":""},{"id":"frage-5-klarheit","label":"Coaching und Reflexion.","topicId":"klarheit","points":1,"image":""},{"id":"frage-5-wachstum","label":"Gemeinsames Lernen.","topicId":"wachstum","points":1,"image":""},{"id":"frage-5-natur","label":"Wald, Wiesen und Berge.","topicId":"natur","points":1,"image":""}],"when":null},{"id":"frage-6","title":"Was wünschst du dir für die nächste Zeit?","kind":"single","required":true,"enabled":true,"topicId":"","choices":[{"id":"frage-6-ruhe","label":"Mehr innere Balance.","topicId":"ruhe","points":1,"image":""},{"id":"frage-6-klarheit","label":"Eine klare Richtung.","topicId":"klarheit","points":1,"image":""},{"id":"frage-6-wachstum","label":"Persönliches Wachstum.","topicId":"wachstum","points":1,"image":""},{"id":"frage-6-natur","label":"Mehr Naturverbundenheit.","topicId":"natur","points":1,"image":""}],"when":null}],"recommendations":[{"id":"klarheit","label":"Persönliche Wegbegleitung kennenlernen","text":"","reference":"/wegbegleitung","kind":"page","topicId":"klarheit","minimum":1,"priority":10,"enabled":true},{"id":"wachstum","label":"Den Seelenschwestern-Kreis kennenlernen","text":"","reference":"/seelenschwestern-kreis","kind":"page","topicId":"wachstum","minimum":1,"priority":10,"enabled":true},{"id":"natur","label":"Naturatelier und Workshops entdecken","text":"","reference":"/naturatelier","kind":"page","topicId":"natur","minimum":1,"priority":10,"enabled":true}]}$seed$::jsonb,true,false);
insert into public.runa_compass_publications(slug,definition,audience,package_id,in_navigation,on_home,source_revision)
select slug,definition,audience,package_id,in_navigation,on_home,revision from public.runa_compass_drafts where slug='natur-kompass';
notify pgrst, 'reload schema';

create table public.runa_compass_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null references public.runa_compass_publications(slug) on delete restrict,
  source_revision integer not null check (source_revision > 0),
  summary jsonb not null check (jsonb_typeof(summary)='object' and octet_length(summary::text)<=12000),
  created_at timestamptz not null default now()
);
create index runa_compass_result_owner on public.runa_compass_results(user_id,created_at desc);
alter table public.runa_compass_results enable row level security;
revoke all on public.runa_compass_results from public,anon,authenticated;
grant select,delete on public.runa_compass_results to authenticated;
grant insert (slug,source_revision,summary) on public.runa_compass_results to authenticated;
create policy runa_compass_results_owner on public.runa_compass_results for select to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_compass_results_save on public.runa_compass_results for insert to authenticated
with check (user_id=(select auth.uid()) and (select public.runa_community_access()) and exists (
  select 1 from public.runa_compass_publications p
  where p.slug=runa_compass_results.slug and p.visible and p.source_revision=runa_compass_results.source_revision
));
create policy runa_compass_results_delete on public.runa_compass_results for delete to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));
notify pgrst, 'reload schema';
