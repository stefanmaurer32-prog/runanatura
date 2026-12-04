create table public.runa_waitlist_reviews (
  session_id uuid not null references public.offer_sessions(id) on delete cascade,
  revision integer not null check (revision>0),
  decision text not null check (decision in ('proposed','confirmed','withdrawn')),
  review_version text not null check (review_version ~ '^[a-f0-9]{32}$'),
  booking_number bigint not null,
  participants integer not null check (participants>0),
  free_places bigint not null check (free_places>=participants),
  starts_at timestamptz not null,
  note text not null check (char_length(note)<=500),
  recorded_at timestamptz not null default clock_timestamp(),
  recorded_by uuid references auth.users(id) on delete set null,
  primary key (session_id,revision)
);

alter table public.runa_waitlist_reviews enable row level security;
revoke all on public.runa_waitlist_reviews from public,anon,authenticated,service_role;
grant select on public.runa_waitlist_reviews to authenticated;
create policy runa_waitlist_reviews_admin_read on public.runa_waitlist_reviews
  for select to authenticated using ((select public.is_admin()));

create function runa_booking_access.waitlist_review_version(p_preview jsonb)
returns text language sql immutable strict security invoker set search_path=''
as $$
  select md5((p_preview - array['title','simulated_expiry','reminder_at'])::text);
$$;
revoke all on function runa_booking_access.waitlist_review_version(jsonb) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.waitlist_review_version(jsonb) to authenticated;

create function public.runa_read_waitlist_review(p_session uuid,p_offset integer default 0)
returns jsonb language plpgsql stable security invoker set search_path=''
as $$
declare
  preview jsonb;
  version text;
  latest public.runa_waitlist_reviews%rowtype;
  history jsonb;
begin
  preview := public.runa_waitlist_session_preview(p_session);
  if preview is null then return null; end if;
  version := runa_booking_access.waitlist_review_version(preview);
  select r.* into latest from public.runa_waitlist_reviews r
    where r.session_id=p_session order by r.revision desc limit 1;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.revision desc),'[]'::jsonb) into history from (
    select r.revision,r.decision,r.booking_number::text,r.participants,r.free_places,r.starts_at,r.note,r.recorded_at
    from public.runa_waitlist_reviews r where r.session_id=p_session
    order by r.revision desc offset greatest(coalesce(p_offset,0),0) limit 21
  ) h;
  return jsonb_build_object(
    'preview',preview,'version',version,'revision',coalesce(latest.revision,0),'decision',latest.decision,
    'stale',coalesce(latest.decision<>'withdrawn' and latest.review_version is distinct from version,false),
    'history',history
  );
end;
$$;

create function runa_booking_access.record_waitlist_review(
  p_session uuid,p_revision integer,p_version text,p_decision text,p_note text
) returns text language plpgsql security definer set search_path=''
as $$
declare
  preview jsonb;
  version text;
  latest public.runa_waitlist_reviews%rowtype;
  reason text := btrim(coalesce(p_note,''), E' \n\r\t');
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_session is null or p_revision is null or p_revision<0 or p_revision>=2147483647
    or p_version is null or p_version !~ '^[a-f0-9]{32}$' or p_decision is null
    or p_decision not in ('proposed','confirmed','withdrawn') or char_length(reason)>500 then return 'invalid'; end if;

  -- Use the same appointment lock as the existing booking flow.
  perform 1 from public.offer_sessions s where s.id=p_session for update;
  if not found then return 'unavailable'; end if;
  select r.* into latest from public.runa_waitlist_reviews r
    where r.session_id=p_session order by r.revision desc limit 1;
  if p_revision<>coalesce(latest.revision,0) then return 'changed'; end if;
  if p_decision='withdrawn' then
    if latest.decision is null or latest.decision='withdrawn' then return 'ineligible'; end if;
  else
    preview := public.runa_waitlist_session_preview(p_session);
    version := runa_booking_access.waitlist_review_version(preview);
    if version is distinct from p_version then return 'changed'; end if;
    if preview->>'result_code' is distinct from 'ready' then return 'ineligible'; end if;
    if p_decision='confirmed' and latest.decision is distinct from 'proposed' then return 'ineligible'; end if;
    if p_decision='confirmed' and latest.review_version is distinct from version then return 'changed'; end if;
    if p_decision='proposed' and latest.decision<>'withdrawn' and latest.review_version=version then return 'already_open'; end if;
  end if;

  insert into public.runa_waitlist_reviews
    (session_id,revision,decision,review_version,booking_number,participants,free_places,starts_at,note,recorded_by)
  values (p_session,p_revision+1,p_decision,
    coalesce(version,latest.review_version),
    coalesce((preview#>>'{candidate,booking_number}')::bigint,latest.booking_number),
    coalesce((preview#>>'{candidate,participants}')::integer,latest.participants),
    coalesce((preview->>'free_places')::bigint,latest.free_places),
    coalesce((preview->>'starts_at')::timestamptz,latest.starts_at),
    reason,auth.uid());
  return 'saved';
end;
$$;

create function public.runa_record_waitlist_review(
  p_session uuid,p_revision integer,p_version text,p_decision text,p_note text
) returns text language sql security invoker set search_path=''
as $$ select runa_booking_access.record_waitlist_review(p_session,p_revision,p_version,p_decision,p_note); $$;

revoke all on function public.runa_read_waitlist_review(uuid,integer),
  public.runa_record_waitlist_review(uuid,integer,text,text,text),
  runa_booking_access.record_waitlist_review(uuid,integer,text,text,text)
from public,anon,authenticated,service_role;
grant execute on function public.runa_read_waitlist_review(uuid,integer),
  public.runa_record_waitlist_review(uuid,integer,text,text,text),
  runa_booking_access.record_waitlist_review(uuid,integer,text,text,text)
to authenticated;
