-- Customer OAuth identities can be linked by Supabase to an existing email address.
-- An OAuth session cannot inherit the administrative privileges of that account.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role in ('admin', 'superadmin')
  )
  and not (
    (coalesce((select auth.jwt())->'amr', '[]'::jsonb) @> '[{"method":"oauth"}]'::jsonb)
    or (coalesce((select auth.jwt())->'amr', '[]'::jsonb) @> '["oauth"]'::jsonb)
  );
$function$;
