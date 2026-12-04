-- Profile creation is only invoked by the Auth table trigger.
revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
