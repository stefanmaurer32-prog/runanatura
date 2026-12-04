create schema runa_navigation;
revoke all on schema runa_navigation from public;
grant usage on schema runa_navigation to anon, authenticated;

create table public.cms_menu_configuration (
  id boolean primary key default true check (id),
  draft jsonb not null,
  published jsonb not null,
  previous jsonb,
  revision integer not null default 1 check (revision>0),
  version integer not null default 1 check (version>0),
  published_at timestamptz not null default now(),
  check (jsonb_typeof(draft)='object' and octet_length(draft::text)<=250000),
  check (jsonb_typeof(published)='object' and octet_length(published::text)<=250000)
);
alter table public.cms_menu_configuration enable row level security;
revoke all on public.cms_menu_configuration from public,anon,authenticated;
grant select on public.cms_menu_configuration to authenticated;
create policy cms_menu_admin_read on public.cms_menu_configuration for select to authenticated
using ((select public.is_admin()));

-- Copy the legacy placements once, preserving the actual website links rather than tying the menus together.
with modes as (
  select unnest(array['draft','published']) as mode
), legacy as (
  select 'draft'::text as mode,n.location,n.id,n.label,n.url,n.parent_id,n.sort_order,n.visible as active
  from public.cms_navigation n where n.location in ('header','footer')
  union all
  select 'published',n.location,i.id,i.label,i.url,i.parent_id,i.sort_order,true
  from public.cms_published_navigation n
  cross join lateral jsonb_to_recordset(n.items) i(id uuid,label text,url text,parent_id uuid,sort_order integer)
), compass as (
  select md5('runa-menu-compass/'||c.slug)::uuid as id, c.definition->>'title' as label,
    case when c.slug='natur-kompass' then '/natur-kompass' else '/natur-kompass/'||c.slug end as url,
    (9000+row_number() over(order by c.slug))::integer as sort_order
  from public.runa_compass_publications c
  where c.visible and c.audience='public' and c.in_navigation
), rows as (
  select l.mode,l.id,l.label,l.url,l.active,
    case when l.location='header' then jsonb_build_object('main',p.placement,'hamburger',p.placement)
      else jsonb_build_object('footer',p.placement) end as placements
  from legacy l cross join lateral (
    select jsonb_build_object('order',greatest(0,coalesce(l.sort_order,0)),
      'parentId',case when exists(select 1 from legacy parent where parent.id=l.parent_id and parent.mode=l.mode and parent.location=l.location)
        then l.parent_id end) as placement
  ) p
  union all
  select m.mode,c.id,c.label,c.url,true,
    jsonb_build_object('main',p.placement,'hamburger',p.placement)
  from modes m cross join compass c
  cross join lateral (select jsonb_build_object('order',c.sort_order,'parentId',null) as placement) p
  where not exists(select 1 from legacy l where l.mode=m.mode and l.location='header' and l.url=c.url and l.active)
  union all
  select m.mode,'10000000-0000-4000-8000-000000000001'::uuid,'Newsletter','/newsletter',true,
    jsonb_build_object('hamburger',jsonb_build_object('order',9999,'parentId',null))
  from modes m where not exists(select 1 from legacy l where l.mode=m.mode and l.location='header' and l.url='/newsletter' and l.active)
  union all
  select m.mode,'10000000-0000-4000-8000-000000000002'::uuid,'Mitgliederbereich','/mitglieder',true,
    jsonb_build_object('footer',jsonb_build_object('order',0,'parentId',null))
  from modes m where not exists(select 1 from legacy l where l.mode=m.mode and l.location='footer' and l.url='/mitglieder' and l.active)
  union all
  select m.mode,md5('runa-menu-members/'||e.url)::uuid,e.label,e.url,true,
    jsonb_build_object('members',jsonb_build_object('order',e.rank,'parentId',null))
  from modes m cross join (values
    (1,'Mitgliederübersicht','/mitglieder'),
    (2,'Mein Konto','/mitglieder/konto'),
    (3,'Runa Natur Kompass','/mitglieder/natur-kompass'),
    (4,'Meine Auswertungen','/mitglieder/kompass-ergebnisse'),
    (5,'Audiothek','/mitglieder/audiothek'),
    (6,'Runa Lernwelt','/mitglieder/kursmaterial'),
    (7,'Community','/mitglieder/community'),
    (8,'Meine Buchungen','/mitglieder/buchungen')
  ) e(rank,label,url)
), configurations as (
  select mode,jsonb_build_object('mobileMode','hamburger','items',jsonb_agg(
    jsonb_build_object('id',id,'label',label,'url',url,'active',active,'audience','all','packageId',null,
      'devices',jsonb_build_array('desktop','tablet','phone'),'icon','none','placements',placements)
    order by id
  )) as menu from rows group by mode
)
insert into public.cms_menu_configuration(draft,published)
select d.menu,p.menu from configurations d cross join configurations p where d.mode='draft' and p.mode='published';

create function runa_navigation.update_menu(p_action text,p_revision integer,p_version integer,p_draft jsonb)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  state public.cms_menu_configuration;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then return jsonb_build_object('status','denied'); end if;
  select * into state from public.cms_menu_configuration where id for update;
  if not found or state.revision is distinct from p_revision or state.version is distinct from p_version then
    return jsonb_build_object('status','conflict');
  end if;

  case p_action
    when 'save' then
      if jsonb_typeof(p_draft) is distinct from 'object' or octet_length(p_draft::text)>250000
        or coalesce(p_draft->>'mobileMode','') not in ('merge','hamburger','custom')
        or jsonb_typeof(p_draft->'items') is distinct from 'array' then
        return jsonb_build_object('status','invalid');
      end if;
      if jsonb_array_length(p_draft->'items')>120 or exists(
        select 1 from jsonb_array_elements(p_draft->'items') j(item)
        where jsonb_typeof(j.item) is distinct from 'object'
          or coalesce(j.item->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
          or jsonb_typeof(j.item->'placements') is distinct from 'object'
          or jsonb_typeof(j.item->'active') is distinct from 'boolean'
          or coalesce(j.item->>'audience','') not in ('all','guest','member','package')
      ) or exists(
        select 1 from jsonb_array_elements(p_draft->'items') j(item) group by j.item->>'id' having count(*)>1
      ) then return jsonb_build_object('status','invalid'); end if;
      update public.cms_menu_configuration set draft=p_draft,revision=revision+1 where id returning * into state;
    when 'publish' then
      if state.published is distinct from state.draft then
        update public.cms_menu_configuration set previous=published,published=draft,version=version+1,published_at=now()
        where id returning * into state;
      end if;
    when 'restore' then
      if state.previous is null then return jsonb_build_object('status','invalid'); end if;
      update public.cms_menu_configuration set draft=previous,revision=revision+1 where id returning * into state;
    else return jsonb_build_object('status','invalid');
  end case;
  return jsonb_build_object('status','ok','state',to_jsonb(state));
end;
$function$;
revoke all on function runa_navigation.update_menu(text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function runa_navigation.update_menu(text,integer,integer,jsonb) to authenticated;

create function public.cms_update_site_menu(p_action text,p_revision integer,p_version integer,p_draft jsonb default null)
returns jsonb
language sql set search_path=''
as $function$
  select runa_navigation.update_menu(p_action,p_revision,p_version,p_draft)
$function$;
revoke all on function public.cms_update_site_menu(text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function public.cms_update_site_menu(text,integer,integer,jsonb) to authenticated;

create function runa_navigation.read_menu()
returns jsonb
language sql stable security definer set search_path=''
as $function$
  with recursive viewer as (
    select auth.uid() as id, coalesce(public.runa_community_access(),false) as member
  ), allowed as (
    select v.member,array(
      select a.package_id::text from public.runa_membership_assignments a
      where v.member and a.user_id=v.id and a.revoked_at is null and a.starts_at<=now()
        and (a.expires_at is null or a.expires_at>now())
    ) as packages from viewer v
  ), menu as (
    select c.published,v.member,v.packages from public.cms_menu_configuration c cross join allowed v where c.id
  ), candidates as (
    select i.ordinality,i.value,case when m.member then i.value->'placements'
      else (i.value->'placements')-'members' end as placements
    from menu m cross join lateral jsonb_array_elements(m.published->'items') with ordinality i(value,ordinality)
    where i.value->'active'='true'::jsonb and (
      case i.value->>'audience'
        when 'all' then true
        when 'guest' then not m.member
        when 'member' then m.member
        when 'package' then m.member and i.value->>'packageId'=any(m.packages)
        else false
      end
    )
  ), positions as (
    select c.ordinality,c.value->>'id' as item_id,p.key as area,p.value as position
    from candidates c cross join lateral jsonb_each(c.placements) p
  ), visible as (
    select p.ordinality,p.item_id,p.area,p.position,array[p.item_id] as ancestors
    from positions p where p.position->>'parentId' is null
    union all
    select child.ordinality,child.item_id,child.area,child.position,parent.ancestors||child.item_id
    from visible parent join positions child on child.area=parent.area and child.position->>'parentId'=parent.item_id
    where not (child.item_id=any(parent.ancestors))
  ), entries as (
    select ordinality,jsonb_object_agg(area,position) as placements from visible group by ordinality
  )
  select jsonb_build_object('mobileMode',m.published->>'mobileMode','items',coalesce((
    select jsonb_agg(c.value||jsonb_build_object('audience','all','packageId',null,'placements',e.placements) order by c.ordinality)
    from candidates c join entries e on e.ordinality=c.ordinality
  ),'[]'::jsonb)) from menu m
$function$;
revoke all on function runa_navigation.read_menu() from public,anon,authenticated;
grant execute on function runa_navigation.read_menu() to anon,authenticated;

create function public.cms_read_site_menu()
returns jsonb
language sql stable set search_path=''
as $function$
  select runa_navigation.read_menu()
$function$;
revoke all on function public.cms_read_site_menu() from public,anon,authenticated;
grant execute on function public.cms_read_site_menu() to anon,authenticated;
notify pgrst,'reload schema';
