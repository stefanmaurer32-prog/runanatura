create function runa_privacy_internal.account_closure_inventory(p_case uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  subject_id uuid;
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;

  select requester_user_id into subject_id from public.runa_privacy_cases
  where id = p_case and request_kind = 'account_closure' and status <> 'closed' and identity_method is not null;
  if subject_id is null then
    raise exception using errcode = '22023', message = 'Verified open closure case with linked account required';
  end if;

  return pg_catalog.jsonb_build_object(
    'profiles', (select count(*) from public.profiles where id = subject_id),
    'memberships', (select count(*) from public.runa_membership_assignments where user_id = subject_id),
    'orders', (select count(*) from public.runa_digital_orders where user_id = subject_id),
    'bookings', (select count(*) from public.bookings where user_id = subject_id)
  );
end;
$function$;

revoke all on function runa_privacy_internal.account_closure_inventory(uuid) from public, anon, authenticated;
grant execute on function runa_privacy_internal.account_closure_inventory(uuid) to authenticated;

create function public.runa_account_closure_inventory(p_case uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.account_closure_inventory(p_case);
$function$;

revoke all on function public.runa_account_closure_inventory(uuid) from public, anon, authenticated;
grant execute on function public.runa_account_closure_inventory(uuid) to authenticated;
