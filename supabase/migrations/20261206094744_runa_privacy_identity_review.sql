alter table public.runa_privacy_cases
  add column identity_method text check (identity_method in ('account', 'known_email', 'manual', 'representation'));

alter table public.runa_privacy_case_events
  add column identity_method text check (identity_method in ('account', 'known_email', 'manual', 'representation')),
  drop constraint runa_privacy_case_events_event_type_check,
  add constraint runa_privacy_case_events_event_type_check
    check (event_type in ('intake', 'case_updated', 'identity_reviewed'));

grant update (identity_method) on public.runa_privacy_cases to authenticated;

create or replace function runa_privacy_internal.log_case_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
    values (new.id, auth.uid(), 'intake', new.status, new.due_on);
    return new;
  end if;

  if old.status is distinct from new.status or old.due_on is distinct from new.due_on then
    insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
    values (new.id, auth.uid(), 'case_updated', new.status, new.due_on);
  end if;

  if old.identity_method is distinct from new.identity_method then
    insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on, identity_method)
    values (new.id, auth.uid(), 'identity_reviewed', new.status, new.due_on, new.identity_method);
  end if;
  return new;
end;
$function$;

drop trigger runa_privacy_case_log on public.runa_privacy_cases;
create trigger runa_privacy_case_log
  after insert or update of status, due_on, identity_method on public.runa_privacy_cases
  for each row execute function runa_privacy_internal.log_case_event();
