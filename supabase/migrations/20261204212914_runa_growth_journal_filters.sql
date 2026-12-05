alter table public.runa_growth_journal
  add column mood text check (mood in ('calm','content','energized','thoughtful','tense','tired'));

grant insert (mood), update (mood) on public.runa_growth_journal to authenticated;

create function public.runa_search_growth_journal(p_term text)
returns setof public.runa_growth_journal
language sql stable security invoker
set search_path = ''
as $function$
  select entry.* from public.runa_growth_journal entry
  where entry.user_id=(select auth.uid())
    and char_length(btrim(p_term)) between 1 and 120
    and (
      strpos(lower(entry.title),lower(btrim(p_term))) > 0
      or strpos(lower(entry.note),lower(btrim(p_term))) > 0
    );
$function$;
revoke all on function public.runa_search_growth_journal(text) from public, anon, authenticated;
grant execute on function public.runa_search_growth_journal(text) to authenticated;

notify pgrst, 'reload schema';
