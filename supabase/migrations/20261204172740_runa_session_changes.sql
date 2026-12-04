create table runa_booking_access.session_changes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.offer_sessions(id) on delete cascade,
  revision integer not null check (revision>0),
  previous_start timestamptz not null,
  previous_end timestamptz not null,
  new_start timestamptz not null,
  new_end timestamptz not null,
  changed_at timestamptz not null default clock_timestamp(),
  changed_by uuid references auth.users(id) on delete set null,
  unique (session_id,revision),
  check (previous_end>previous_start and new_end>new_start and previous_start<>new_start)
);
create table runa_booking_access.session_change_responses (
  id uuid primary key default gen_random_uuid(),
  change_id uuid not null references runa_booking_access.session_changes(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','accepted','alternative_requested','transferred')),
  option_id uuid references public.offer_sessions(id) on delete set null,
  option_start timestamptz,
  revision integer not null default 0 check (revision>=0),
  unique (change_id,booking_id)
);
create index session_change_responses_booking on runa_booking_access.session_change_responses(booking_id);
alter table runa_booking_access.session_changes enable row level security;
alter table runa_booking_access.session_change_responses enable row level security;
revoke all on runa_booking_access.session_changes,runa_booking_access.session_change_responses from public,anon,authenticated,service_role;

create function runa_booking_access.session_change_options(p_offer uuid,p_original uuid,p_places integer)
returns table(id uuid,starts_at timestamptz,ends_at timestamptz,location text)
language sql stable security invoker set search_path=''
as $$
  select s.id,s.starts_at,s.ends_at,s.location
  from public.offer_sessions s
  where s.offer_id=p_offer and s.id<>p_original and s.status='scheduled' and s.starts_at>statement_timestamp()
    and s.max_participants-p_places >= (
      select coalesce(sum(b.participants),0)
      from public.bookings b where b.session_id=s.id and (
        b.status in ('confirmed','completed','no_show') or (b.status='pending' and b.reservation_expires_at>statement_timestamp())
      )
    )
  order by s.starts_at,s.id;
$$;
revoke all on function runa_booking_access.session_change_options(uuid,uuid,integer) from public,anon,authenticated,service_role;

create function runa_booking_access.apply_session_change(p_session uuid,p_version timestamptz,p_new_start timestamptz)
returns text
language plpgsql security definer set search_path=''
as $$
declare
  old public.offer_sessions%rowtype;
  change_id uuid;
  next_revision integer;
  delta interval;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_version is null or p_new_start is null or not isfinite(p_new_start) or p_new_start<=statement_timestamp() then return 'invalid'; end if;
  select * into old from public.offer_sessions s where s.id=p_session for update;
  if not found or old.status<>'scheduled' or old.starts_at<=statement_timestamp() then return 'ineligible'; end if;
  if old.updated_at<>p_version then return 'changed'; end if;
  if old.starts_at=p_new_start then return 'invalid'; end if;
  if exists(select 1 from public.offer_sessions s where s.offer_id=old.offer_id and s.id<>p_session and s.starts_at=p_new_start and s.status='scheduled') then
    return 'conflict';
  end if;
  delta := p_new_start-old.starts_at;
  select coalesce(max(c.revision),0)+1 into next_revision from runa_booking_access.session_changes c where c.session_id=p_session;
  update public.offer_sessions set starts_at=p_new_start,ends_at=old.ends_at+delta,
    booking_opens_at=old.booking_opens_at+delta,booking_closes_at=old.booking_closes_at+delta
    where id=p_session;
  insert into runa_booking_access.session_changes(session_id,revision,previous_start,previous_end,new_start,new_end,changed_by)
    values(p_session,next_revision,old.starts_at,old.ends_at,p_new_start,old.ends_at+delta,auth.uid()) returning id into change_id;
  insert into runa_booking_access.session_change_responses(change_id,booking_id)
    select change_id,b.id from public.bookings b
    where b.session_id=p_session and b.offer_id=old.offer_id and b.status='confirmed' and not b.is_test_booking;
  return 'saved';
exception when unique_violation then return 'conflict';
end;
$$;

create function runa_booking_access.read_admin_session_change(p_session uuid,p_response uuid,p_offset integer)
returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'Administrator access required' using errcode='42501'; end if;
  select jsonb_build_object(
    'session_id',s.id,'version',s.updated_at,'title',o.title,'location',coalesce(nullif(s.location,''),o.location),
    'starts_at',s.starts_at,'ends_at',s.ends_at,'can_move',s.status='scheduled' and s.starts_at>statement_timestamp(),
    'change',case when c.id is not null then jsonb_build_object('previous_start',c.previous_start,'previous_end',c.previous_end,
      'new_start',c.new_start,'new_end',c.new_end,'current',s.status='scheduled' and s.starts_at=c.new_start and s.ends_at=c.new_end) end,
    'responses',(
      select coalesce(jsonb_agg(to_jsonb(view_row) order by view_row.booking_number_length,view_row.booking_number),'[]'::jsonb)
      from (
        select r.id,b.booking_number::text,char_length(b.booking_number::text) as booking_number_length,r.state,r.revision,
          b.user_id is not null as has_account,r.option_start,
          case when p_response is not null then b.first_name end as first_name,
          case when p_response is not null then b.last_name end as last_name,
          case when p_response is not null then b.email end as email
        from runa_booking_access.session_change_responses r join public.bookings b on b.id=r.booking_id
        where r.change_id=c.id and (p_response is null or r.id=p_response)
        order by b.booking_number,b.id offset greatest(coalesce(p_offset,0),0) limit 25
      ) view_row
    )
  ) into result from public.offer_sessions s join public.offers o on o.id=s.offer_id
  left join lateral (select x.* from runa_booking_access.session_changes x where x.session_id=s.id order by revision desc limit 1) c on true
  where s.id=p_session and (p_response is null or exists(
    select 1 from runa_booking_access.session_change_responses r where r.id=p_response and r.change_id=c.id
  ));
  return result;
end;
$$;

create function runa_booking_access.read_member_session_changes(p_response uuid)
returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.user_roles u where u.user_id=auth.uid() and u.role in ('member','admin','superadmin')) then
    raise exception 'Member access required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(view_row) order by view_row.changed_at desc,view_row.id),'[]'::jsonb) into result
  from (
    select r.id,b.booking_number::text,o.title,c.changed_at,c.previous_start,c.previous_end,c.new_start,c.new_end,
      coalesce(nullif(s.location,''),o.location) as location,r.state,r.revision,r.option_start,
      s.status='scheduled' and s.starts_at=c.new_start and s.ends_at=c.new_end and s.starts_at>statement_timestamp()
        and b.session_id=s.id and b.status='confirmed' and r.state<>'transferred' as can_respond,
      (select coalesce(jsonb_agg(to_jsonb(opt) order by opt.starts_at,opt.id),'[]'::jsonb)
        from (select * from runa_booking_access.session_change_options(b.offer_id,c.session_id,b.participants) limit 30) opt
      ) as options
    from runa_booking_access.session_change_responses r
    join runa_booking_access.session_changes c on c.id=r.change_id
    join public.bookings b on b.id=r.booking_id
    join public.offer_sessions s on s.id=c.session_id
    join public.offers o on o.id=b.offer_id
    where b.user_id=auth.uid() and not b.is_test_booking and (p_response is null or r.id=p_response)
      and not exists(select 1 from runa_booking_access.session_changes newer where newer.session_id=c.session_id and newer.revision>c.revision)
    order by c.changed_at desc,r.id limit 30
  ) view_row;
  return result;
end;
$$;

create function runa_booking_access.write_session_change_response(p_response uuid,p_revision integer,p_action text,p_option uuid)
returns text
language plpgsql security definer set search_path=''
as $$
declare
  wanted runa_booking_access.session_change_responses%rowtype;
  change runa_booking_access.session_changes%rowtype;
  booking public.bookings%rowtype;
  source public.offer_sessions%rowtype;
  alternative record;
  option_id uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.user_roles u where u.user_id=auth.uid() and u.role in ('member','admin','superadmin')) then
    raise exception 'Member access required' using errcode='42501';
  end if;
  if p_revision is null or p_revision<0 or p_revision>=2147483647 or p_action is null
     or p_action not in ('accept','alternative','transfer') then return 'invalid'; end if;
  if p_action='transfer' and public.is_admin() is distinct from true then raise exception 'Administrator access required' using errcode='42501'; end if;

  select r.* into wanted from runa_booking_access.session_change_responses r join public.bookings b on b.id=r.booking_id
    where r.id=p_response and (p_action='transfer' or b.user_id=auth.uid());
  if not found then return 'ineligible'; end if;
  select c.* into change from runa_booking_access.session_changes c where c.id=wanted.change_id;
  if not found then return 'changed'; end if;
  option_id := case p_action when 'transfer' then wanted.option_id when 'alternative' then p_option end;
  -- The public booking RPC also locks the target session before checking its capacity.
  perform 1 from public.offer_sessions s where s.id in (change.session_id,option_id) order by s.id for update;
  select r.* into wanted from runa_booking_access.session_change_responses r where r.id=p_response for update;
  if not found or wanted.revision<>p_revision or wanted.state='transferred' then return 'changed'; end if;
  select b.* into booking from public.bookings b where b.id=wanted.booking_id for update;
  select s.* into source from public.offer_sessions s where s.id=change.session_id;
  if booking.id is null or booking.session_id<>change.session_id or booking.status<>'confirmed' or booking.is_test_booking
     or (p_action<>'transfer' and booking.user_id is distinct from auth.uid()) then return 'ineligible'; end if;
  if source.status<>'scheduled' or source.starts_at<>change.new_start or source.ends_at<>change.new_end
     or source.starts_at<=statement_timestamp()
     or exists(select 1 from runa_booking_access.session_changes x where x.session_id=change.session_id and x.revision>change.revision)
     then return 'changed'; end if;

  if p_action='accept' then
    update runa_booking_access.session_change_responses set state='accepted',option_id=null,option_start=null,revision=revision+1 where id=p_response;
    return 'accepted';
  end if;

  select opt.* into alternative from runa_booking_access.session_change_options(booking.offer_id,source.id,booking.participants) opt where opt.id=option_id;
  if not found then return 'option_unavailable'; end if;
  if p_action='alternative' then
    update runa_booking_access.session_change_responses set state='alternative_requested',option_id=alternative.id,
      option_start=alternative.starts_at,revision=revision+1 where id=p_response;
    return 'requested';
  end if;

  if wanted.state<>'alternative_requested' or wanted.option_id is distinct from option_id
     or wanted.option_start is distinct from alternative.starts_at then return 'changed'; end if;
  update public.bookings set session_id=alternative.id where id=booking.id;
  update runa_booking_access.session_change_responses set state='transferred',revision=revision+1 where id=p_response;
  return 'transferred';
end;
$$;

revoke all on function runa_booking_access.apply_session_change(uuid,timestamptz,timestamptz),
  runa_booking_access.read_admin_session_change(uuid,uuid,integer),
  runa_booking_access.read_member_session_changes(uuid),
  runa_booking_access.write_session_change_response(uuid,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.apply_session_change(uuid,timestamptz,timestamptz),
  runa_booking_access.read_admin_session_change(uuid,uuid,integer),
  runa_booking_access.read_member_session_changes(uuid),
  runa_booking_access.write_session_change_response(uuid,integer,text,uuid) to authenticated;

create function public.runa_apply_session_change(p_session uuid,p_version timestamptz,p_new_start timestamptz)
returns text language sql security invoker set search_path=''
as $$ select runa_booking_access.apply_session_change(p_session,p_version,p_new_start); $$;
create function public.runa_read_admin_session_change(p_session uuid,p_response uuid default null,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_booking_access.read_admin_session_change(p_session,p_response,p_offset); $$;
create function public.runa_read_member_session_changes(p_response uuid default null)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_booking_access.read_member_session_changes(p_response); $$;
create function public.runa_write_session_change_response(p_response uuid,p_revision integer,p_action text,p_option uuid default null)
returns text language sql security invoker set search_path=''
as $$ select runa_booking_access.write_session_change_response(p_response,p_revision,p_action,p_option); $$;
revoke all on function public.runa_apply_session_change(uuid,timestamptz,timestamptz),
  public.runa_read_admin_session_change(uuid,uuid,integer),public.runa_read_member_session_changes(uuid),
  public.runa_write_session_change_response(uuid,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.runa_apply_session_change(uuid,timestamptz,timestamptz),
  public.runa_read_admin_session_change(uuid,uuid,integer),public.runa_read_member_session_changes(uuid),
  public.runa_write_session_change_response(uuid,integer,text,uuid) to authenticated;

-- Improve the unchanged starter draft; keep edited or released versions intact.
update public.runa_email_templates
set draft=draft || jsonb_build_object(
  'body',E'Hallo {{vorname}}\n\nIch habe {{kursname}} verschoben. Der neue Termin ist am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Bitte gib mir Bescheid, ob der neue Termin für dich passt.\n\nVon Herzen\nFabienne\n\nRuna Natura – Zurück zu dir.',
  'buttonLabel','Termin bestätigen oder Alternative wählen','buttonUrl','{{kundenkonto}}'
),revision=revision+1
where segment='kurse' and event_key='kurs_verschiebung' and purpose='transactional' and released is null
  and trashed_at is null and revision=1 and draft->>'body'=
  E'Hallo {{vorname}}\n\nIch habe {{kursname}} verschoben. Der neue Termin ist am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Melde dich gern, wenn der neue Termin für dich schwierig ist.\n\nVon Herzen\nFabienne\n\nRuna Natura – Zurück zu dir.';
