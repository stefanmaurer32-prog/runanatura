create table public.runa_email_placeholders (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{0,59}$'),
  aliases text[] not null default '{}',
  label text not null check (char_length(btrim(label)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  source text not null check (source in (
    'fixed','vorname','nachname','kursname','kursdatum','kurszeit','kursort','vorbereitungsinformationen',
    'buchungslink','absagelink','reservierungsfrist','bestellnummer','betrag','zahlungslink','downloadlink',
    'kundenkonto','alternative_kursangebote','rueckerstattungsinformationen','bestaetigungslink','passwortlink'
  )),
  kind text not null check (kind in ('text','link')),
  segments text[] not null default '{}' check (
    segments <@ array['kurse','shop','mitglieder','coaching','eigene']::text[]
  ),
  sample text not null default '' check (char_length(sample) <= 2048),
  fixed_value text not null default '' check (char_length(fixed_value) <= 2048),
  on_missing text not null default 'block' check (on_missing in ('block','replace','omit')),
  fallback text not null default '' check (char_length(fallback) <= 2048),
  builtin boolean not null default false,
  archived boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  check (source = 'fixed' or fixed_value = ''),
  check (source = 'fixed' or (kind = 'link') = (source in (
    'buchungslink','absagelink','zahlungslink','downloadlink','kundenkonto','alternative_kursangebote',
    'bestaetigungslink','passwortlink'
  ))),
  check (source not in ('buchungslink','absagelink','zahlungslink','downloadlink','bestaetigungslink','passwortlink')
    or on_missing = 'block'),
  check (on_missing <> 'replace' or char_length(btrim(fallback)) > 0),
  check (sample !~ '[{}]{2}' and fixed_value !~ '[{}]{2}' and fallback !~ '[{}]{2}')
);

alter table public.runa_email_placeholders enable row level security;
revoke all on public.runa_email_placeholders from public, anon, authenticated, service_role;
grant select on public.runa_email_placeholders to authenticated;
create policy runa_email_placeholders_admin_read on public.runa_email_placeholders for select to authenticated
  using ((select public.is_admin()));

insert into public.runa_email_placeholders (key,label,source,kind,sample,builtin) values
  ('vorname','Vorname','vorname','text','Lina',true),
  ('nachname','Nachname','nachname','text','Muster',true),
  ('kursname','Kursname','kursname','text','Ein Morgen im Wald',true),
  ('kursdatum','Kursdatum','kursdatum','text','12. Juni 2027',true),
  ('kurszeit','Kurszeit','kurszeit','text','09.30 Uhr',true),
  ('kursort','Kursort','kursort','text','Naturatelier, Herisau',true),
  ('vorbereitungsinformationen','Informationen zur Vorbereitung','vorbereitungsinformationen','text','Bring bitte wetterfeste Kleidung und etwas zu trinken mit.',true),
  ('buchungslink','Persönlicher Buchungslink','buchungslink','link','https://beispiel.example/platz-bestaetigen',true),
  ('absagelink','Persönlicher Absagelink','absagelink','link','https://beispiel.example/platz-freigeben',true),
  ('reservierungsfrist','Reservierungsfrist','reservierungsfrist','text','5. Juni 2027 um 18.00 Uhr',true),
  ('bestellnummer','Bestellnummer','bestellnummer','text','RN-1005',true),
  ('betrag','Betrag','betrag','text','CHF 45.00',true),
  ('zahlungslink','Persönlicher Zahlungslink','zahlungslink','link','https://beispiel.example/zahlung',true),
  ('downloadlink','Persönlicher Downloadlink','downloadlink','link','https://beispiel.example/download',true),
  ('kundenkonto','Link zum Kundenkonto','kundenkonto','link','https://beispiel.example/mitglieder',true),
  ('alternative_kursangebote','Alternative Kursangebote','alternative_kursangebote','link','https://beispiel.example/angebote',true),
  ('rueckerstattungsinformationen','Rückerstattungsinformationen','rueckerstattungsinformationen','text','Wir informieren dich persönlich über die Bearbeitung deiner Buchung.',true),
  ('bestaetigungslink','Persönlicher Konto-Bestätigungslink','bestaetigungslink','link','https://beispiel.example/konto-bestaetigen',true),
  ('passwortlink','Persönlicher Passwortlink','passwortlink','link','https://beispiel.example/passwort-setzen',true),
  ('google_bewertungslink','Google-Bewertungslink','fixed','link','https://search.google.com/local/writereview?placeid=BEISPIEL',true),
  ('dankeschoen_text','Dankeschön-Text','fixed','text','eine geführte Meditation',true),
  ('dankeschoen_link','Dankeschön-Link','fixed','link','https://beispiel.example/dankeschoen',true);

create function public.runa_email_contains_placeholder(content jsonb, keys text[])
returns boolean
language sql immutable security invoker
set search_path = ''
as $$
  select exists (
    select 1 from unnest(keys) as k(key)
    cross join unnest(array['subject','preheader','body','buttonLabel','buttonUrl']) as field(name)
    where strpos(content->>field.name, '{{' || k.key || '}}') > 0
  );
$$;
revoke all on function public.runa_email_contains_placeholder(jsonb,text[]) from public,anon,authenticated,service_role;
grant execute on function public.runa_email_contains_placeholder(jsonb,text[]) to authenticated;

create function public.runa_email_placeholder_usage(p_id uuid)
returns table (
  template_id uuid, title text, segment text, in_draft boolean, in_release boolean, in_history boolean, rule_titles text[]
)
language sql stable security invoker
set search_path = ''
as $$
  with keys as (
    select array_prepend(p.key,p.aliases) as list from public.runa_email_placeholders p where p.id = p_id
  ), usage as (
    select t.id, t.draft->>'title' as title, t.segment,
      public.runa_email_contains_placeholder(t.draft,k.list) as in_draft,
      public.runa_email_contains_placeholder(t.released,k.list) as in_release,
      exists (select 1 from public.runa_email_template_versions v
        where v.template_id = t.id and public.runa_email_contains_placeholder(v.draft,k.list)) as in_history
    from public.runa_email_templates t cross join keys k
  )
  select u.id, u.title, u.segment, u.in_draft, u.in_release, u.in_history,
    array(select r.title from public.runa_email_schedule_rules r
      where r.template_id = u.id and (u.in_draft or u.in_release) order by r.title)
  from usage u where u.in_draft or u.in_release or u.in_history order by u.title, u.id;
$$;
revoke all on function public.runa_email_placeholder_usage(uuid) from public,anon,authenticated,service_role;
grant execute on function public.runa_email_placeholder_usage(uuid) to authenticated;

-- Only this function mutates the registry. A transaction lock keeps primary keys
-- and aliases unique, including concurrent creations and renames.
create function runa_member_access.save_email_placeholder(p_id uuid,p_revision integer,p_settings jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  existing public.runa_email_placeholders;
  new_id uuid;
  new_key text := p_settings->>'key';
  new_source text := p_settings->>'source';
  new_kind text := p_settings->>'kind';
  new_archived boolean := (p_settings->>'archived')::boolean;
  new_segments text[] := array(select jsonb_array_elements_text(p_settings->'segments'));
  new_aliases text[] := '{}';
begin
  if (select auth.uid()) is null or (select public.is_admin()) is not true then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(174421,31);

  if p_id is not null then
    select * into existing from public.runa_email_placeholders p where p.id = p_id for update;
    if not found or existing.revision is distinct from p_revision then
      raise exception 'placeholder_revision';
    end if;
    if existing.builtin and (existing.source is distinct from new_source or existing.kind is distinct from new_kind) then
      raise exception 'placeholder_builtin_source';
    end if;
    new_aliases := array_remove(existing.aliases,new_key);
    if existing.key <> new_key then new_aliases := array_append(new_aliases,existing.key); end if;
    if (new_archived and not existing.archived) or new_segments is distinct from existing.segments then
      if exists (
        select 1 from public.runa_email_placeholder_usage(existing.id) u
        where (new_archived and not existing.archived)
          or ((u.in_draft or u.in_release) and cardinality(new_segments) > 0 and not (u.segment = any(new_segments)))
      ) then raise exception 'placeholder_in_use'; end if;
    end if;
  end if;
  if exists (
    select 1 from public.runa_email_placeholders p
    where p.id is distinct from p_id and (p.key = new_key or new_key = any(p.aliases))
  ) then raise exception 'placeholder_key_taken'; end if;

  insert into public.runa_email_placeholders
    (id,key,aliases,label,description,source,kind,segments,sample,fixed_value,on_missing,fallback,archived)
  values (
    coalesce(p_id,gen_random_uuid()),new_key,new_aliases,p_settings->>'label',p_settings->>'description',
    new_source,new_kind,new_segments,p_settings->>'sample',p_settings->>'fixed_value',
    p_settings->>'on_missing',p_settings->>'fallback',new_archived
  )
  on conflict (id) do update set
    key=excluded.key, aliases=excluded.aliases, label=excluded.label, description=excluded.description,
    source=excluded.source, kind=excluded.kind, segments=excluded.segments, sample=excluded.sample,
    fixed_value=excluded.fixed_value, on_missing=excluded.on_missing, fallback=excluded.fallback,
    archived=excluded.archived, revision=runa_email_placeholders.revision+1
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function runa_member_access.save_email_placeholder(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function runa_member_access.save_email_placeholder(uuid,integer,jsonb) to authenticated;

create function public.runa_save_email_placeholder(p_id uuid,p_revision integer,p_settings jsonb)
returns uuid
language sql security invoker
set search_path = ''
as $$
  select runa_member_access.save_email_placeholder(p_id,p_revision,p_settings);
$$;
revoke all on function public.runa_save_email_placeholder(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.runa_save_email_placeholder(uuid,integer,jsonb) to authenticated;
