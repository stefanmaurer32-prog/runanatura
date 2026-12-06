-- The existing case policy limits inserts to administrators with a verified second factor.
grant insert (request_message) on public.runa_privacy_cases to authenticated;
