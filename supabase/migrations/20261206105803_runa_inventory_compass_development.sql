create or replace function runa_privacy_internal.account_closure_inventory(p_case uuid)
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
    'bookings', (select count(*) from public.bookings where user_id = subject_id),
    'lesson_progress', (select count(*) from public.runa_course_lesson_progress where user_id = subject_id),
    'lesson_notes', (select count(*) from public.runa_private_lesson_notes where user_id = subject_id),
    'audio_listening', (select count(*) from public.runa_audio_listening where user_id = subject_id),
    'audio_playlists', (select count(*) from public.runa_audio_playlists where user_id = subject_id),
    'forum_posts', (select count(*) from public.runa_community_posts where author_id = subject_id),
    'forum_replies', (select count(*) from public.runa_community_replies where author_id = subject_id),
    'compass_results', (select count(*) from public.runa_compass_results where user_id = subject_id),
    'development_goals', (select count(*) from public.runa_development_goals where user_id = subject_id),
    'development_tasks', (select count(*) from public.runa_development_tasks where user_id = subject_id),
    'development_check_ins', (select count(*) from public.runa_development_check_ins where user_id = subject_id),
    'journal_entries', (select count(*) from public.runa_growth_journal where user_id = subject_id)
  );
end;
$function$;
