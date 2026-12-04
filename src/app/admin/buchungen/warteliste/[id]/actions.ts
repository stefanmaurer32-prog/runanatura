'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { waitlistReviewStates } from '../../../../../lib/waitlist-settings';

const statuses = new Set(['saved', 'changed', 'invalid', 'ineligible', 'already_open', 'unavailable']);

export async function recordWaitlistReview(sessionId: string, revision: number, version: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(sessionId)) redirect('/admin/buchungen');
  const path = `/admin/buchungen/warteliste/${sessionId}`;
  const decision = form.get('decision');
  const note = form.get('note');
  if (typeof decision !== 'string' || !Object.hasOwn(waitlistReviewStates, decision) ||
      typeof note !== 'string' || note.length > 500 || !/^[a-f0-9]{32}$/.test(version) ||
      !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) redirect(`${path}?meldung=invalid`);

  const { data, error } = await supabase.rpc('runa_record_waitlist_review', {
    p_session: sessionId, p_revision: revision, p_version: version, p_decision: decision, p_note: note
  });
  const status = !error && typeof data === 'string' && statuses.has(data) ? data : 'unavailable';
  if (status === 'saved') revalidatePath(path);
  redirect(`${path}?meldung=${status}`);
}
