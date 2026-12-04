-- Acquire the registry's edit lock before either table changes.
select pg_advisory_xact_lock(174421,31);

alter table public.runa_email_schedule_rules
  drop constraint runa_email_schedule_rules_trigger_event_check,
  drop constraint runa_email_schedule_rules_check,
  add constraint runa_email_schedule_rules_trigger_event_check check (
    trigger_event in (
      'course_start','course_end','waitlist_expires','order_placed','order_paid','order_cancelled',
      'member_confirmed','membership_started','membership_expiring','membership_revoked'
    )
  ),
  add constraint runa_email_schedule_rules_check check (
    (trigger_event='course_start' and condition_key='booking_confirmed')
    or (trigger_event='course_end' and condition_key='participation_confirmed')
    or (trigger_event='waitlist_expires' and condition_key='reservation_open')
    or (trigger_event='order_placed' and condition_key='order_open')
    or (trigger_event='order_paid' and condition_key='order_completed' and offset_amount >= 0)
    or (trigger_event='order_cancelled' and condition_key='order_cancelled' and offset_amount >= 0)
    or (trigger_event='member_confirmed' and condition_key='account_confirmed')
    or (trigger_event='membership_started' and condition_key='membership_active' and offset_amount >= 0)
    or (trigger_event='membership_expiring' and condition_key='membership_ends' and offset_amount <= 0)
    or (trigger_event='membership_revoked' and condition_key='membership_revoked' and offset_amount >= 0)
  );

alter table public.runa_email_placeholders
  drop constraint runa_email_placeholders_source_check,
  add constraint runa_email_placeholders_source_check check (source in (
    'fixed','vorname','nachname','kursname','kursdatum','kurszeit','kursort','vorbereitungsinformationen',
    'buchungslink','absagelink','reservierungsfrist','bestellnummer','betrag','zahlungslink','downloadlink',
    'kundenkonto','alternative_kursangebote','rueckerstattungsinformationen','bestaetigungslink','passwortlink',
    'mitgliedschaftsname','mitgliedschaftsende'
  ));

insert into public.runa_email_placeholders (key,label,description,source,kind,segments,sample,builtin)
select seed.key,seed.label,seed.description,seed.key,'text',array['mitglieder']::text[],seed.sample,true
from (values
  ('mitgliedschaftsname','Name des Mitgliedschaftspakets','Name des ausgewählten Pakets.','Runa Jahrespaket'),
  ('mitgliedschaftsende','Mitgliedschaft gültig bis','Gespeichertes Ablaufdatum des Paketzugangs.','12. Juni 2027, 09:30')
) seed(key,label,description,sample)
where not exists (select 1 from public.runa_email_placeholders p where p.key=seed.key or seed.key=any(p.aliases));

-- Supabase Auth state is read only for a single selected Runa account.
create function runa_member_access.email_preview_member(p_user uuid,p_email text)
returns table (user_id uuid,email text,first_name text,last_name text,confirmed_at timestamptz,has_access boolean)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  needle text := nullif(lower(btrim(p_email)), '');
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if (p_user is null) = (needle is null) or char_length(needle)>254 then return; end if;
  return query
    select u.id,u.email::text,p.first_name::text,p.last_name::text,u.email_confirmed_at,scope.has_role
    from auth.users u
    left join public.profiles p on p.id=u.id
    cross join lateral (
      select exists (select 1 from public.user_roles r where r.user_id=u.id
        and r.role in ('member','admin','superadmin')) as has_role
    ) scope
    where u.is_anonymous is false and nullif(btrim(u.email), '') is not null
      and (scope.has_role or exists (select 1 from public.runa_registration_consents c where c.user_id=u.id))
      and ((p_user is not null and u.id=p_user) or (needle is not null and lower(u.email)=needle))
    order by u.id limit 1;
end;
$$;
revoke all on function runa_member_access.email_preview_member(uuid,text) from public,anon,authenticated,service_role;
grant execute on function runa_member_access.email_preview_member(uuid,text) to authenticated;

create function public.runa_email_preview_member(p_user uuid,p_email text)
returns table (user_id uuid,email text,first_name text,last_name text,confirmed_at timestamptz,has_access boolean)
language sql stable security invoker
set search_path = ''
as $$
  select * from runa_member_access.email_preview_member(p_user,p_email);
$$;
revoke all on function public.runa_email_preview_member(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.runa_email_preview_member(uuid,text) to authenticated;

notify pgrst, 'reload schema';
