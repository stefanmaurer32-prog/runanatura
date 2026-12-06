alter table public.runa_privacy_cases
  add column contact_address_revision integer not null default 0;

grant update (contact_address) on public.runa_privacy_cases to authenticated;

create function runa_privacy_internal.log_postal_address_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.status = 'closed' or new.status = 'closed' then
    raise exception using errcode = '22023', message = 'Closed privacy case';
  end if;

  new.contact_address_revision := old.contact_address_revision + 1;
  insert into public.runa_privacy_case_events (case_id, actor_id, event_type, status, due_on)
  values (old.id, auth.uid(), 'case_updated', new.status, new.due_on);
  return new;
end;
$function$;

revoke all on function runa_privacy_internal.log_postal_address_change() from public, anon, authenticated;

create trigger runa_privacy_postal_address_log
  before update of contact_address on public.runa_privacy_cases
  for each row when (old.contact_address is distinct from new.contact_address)
  execute function runa_privacy_internal.log_postal_address_change();
