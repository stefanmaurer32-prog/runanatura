-- A random browser transfer ID can also identify the saved result on a retry.
-- Existing owner-only INSERT and SELECT policies still govern every row.
grant insert(id) on public.runa_compass_results to authenticated;
notify pgrst, 'reload schema';
