'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../../lib/runa-member';
import { sessionChangeAccountHref, sessionChangeAccountPath } from '../../../../../lib/session-change';

const statuses = new Set(['accepted', 'requested', 'invalid', 'ineligible', 'changed', 'option_unavailable']);

export async function answerCourseChange(id: string, revision: number, form: FormData) {
  const { supabase } = await requireRunaMember();
  if (!isLessonId(id)) redirect(sessionChangeAccountPath);
  const path = sessionChangeAccountHref(id);
  const action = form.get('action');
  const option = form.get('option');
  if (!Number.isInteger(revision) || (action !== 'accept' && action !== 'alternative') ||
      (action === 'alternative' && !isLessonId(option))) redirect(`${path}&meldung=invalid`);
  const { data, error } = await supabase.rpc('runa_write_session_change_response', {
    p_response: id, p_revision: revision, p_action: action, p_option: action === 'alternative' ? option : null
  });
  const status = !error && typeof data === 'string' && statuses.has(data) ? data : 'unavailable';
  if (status === 'accepted' || status === 'requested') revalidatePath(sessionChangeAccountPath);
  redirect(`${path}&meldung=${status}`);
}
