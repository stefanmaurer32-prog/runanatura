'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { courseRunDecisionLabels } from '../../../../lib/course-run-decision';

const overviewPath = '/admin/buchungen/durchfuehrung';
const statuses = new Set(['invalid', 'changed', 'ineligible', 'unavailable', 'reason_required', 'saved']);

export async function recordCourseRunDecision(
  sessionId: string, revision: number, checkVersion: string, form: FormData
) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(sessionId)) redirect(overviewPath);
  const detailPath = `${overviewPath}/${sessionId}`;
  const decision = form.get('decision');
  const note = form.get('note');
  if (typeof decision !== 'string' || !Object.hasOwn(courseRunDecisionLabels, decision) ||
      typeof note !== 'string' || note.length > 1000 ||
      !Number.isInteger(revision) || revision < 0 || revision >= 2147483647 ||
      !/^[a-f0-9]{32}$/.test(checkVersion)) redirect(`${detailPath}?meldung=invalid`);

  const { data, error } = await supabase.rpc('runa_record_course_run_decision', {
    p_session: sessionId, p_revision: revision, p_check_version: checkVersion,
    p_decision: decision, p_note: note
  });
  const status = !error && typeof data === 'string' && statuses.has(data) ? data : 'unavailable';
  if (status === 'saved') {
    revalidatePath(overviewPath);
    revalidatePath(detailPath);
  }
  redirect(`${detailPath}?meldung=${status}`);
}
