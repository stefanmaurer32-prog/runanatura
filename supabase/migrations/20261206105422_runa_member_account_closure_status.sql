create function runa_privacy_internal.own_account_closure_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object('reference', c.reference::text, 'status', c.status)
  from public.runa_privacy_cases c
  join public.user_roles r on r.user_id = c.requester_user_id and r.role = 'member'
  join auth.users u on u.id = c.requester_user_id and u.email_confirmed_at is not null
  where c.requester_user_id = (select auth.uid())
    and not coalesce(u.is_anonymous, false)
    and c.request_kind = 'account_closure'
    and c.status <> 'closed';
$function$;

revoke all on function runa_privacy_internal.own_account_closure_status() from public, anon, authenticated;
grant execute on function runa_privacy_internal.own_account_closure_status() to authenticated;

create function public.runa_own_account_closure_status()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.own_account_closure_status();
$function$;

revoke all on function public.runa_own_account_closure_status() from public, anon, authenticated;
grant execute on function public.runa_own_account_closure_status() to authenticated;
