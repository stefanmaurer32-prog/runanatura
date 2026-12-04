'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { courseRunDecisionLabels } from '../../../../lib/course-run-decision';
import { parseZurichLocalTime } from '../../../../lib/zurich-local-time';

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

const moveStatuses = new Set(['invalid', 'changed', 'ineligible', 'conflict', 'option_unavailable', 'saved', 'transferred']);

export async function moveCourseSession(id: string, version: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) redirect(overviewPath);
  const path = `${overviewPath}/${id}/verschieben`;
  const newStart = parseZurichLocalTime(form.get('startsAt'));
  if (!newStart || !Number.isFinite(Date.parse(version)) || form.get('confirm') !== 'on') redirect(`${path}?meldung=invalid`);
  const { data, error } = await supabase.rpc('runa_apply_session_change', { p_session: id, p_version: version, p_new_start: newStart });
  const status = !error && typeof data === 'string' && moveStatuses.has(data) ? data : 'unavailable';
  if (status === 'saved') {
    revalidatePath('/admin/buchungen');
    revalidatePath(overviewPath);
    revalidatePath('/mitglieder/buchungen');
  }
  redirect(`${path}?meldung=${status}`);
}

export async function transferCourseBooking(id: string, responseId: string, revision: number) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) redirect(overviewPath);
  const path = `${overviewPath}/${id}/verschieben`;
  if (!isLessonId(responseId) || !Number.isInteger(revision)) redirect(`${path}?meldung=invalid`);
  const { data, error } = await supabase.rpc('runa_write_session_change_response', {
    p_response: responseId, p_revision: revision, p_action: 'transfer'
  });
  const status = !error && typeof data === 'string' && moveStatuses.has(data) ? data : 'unavailable';
  if (status === 'transferred') {
    revalidatePath('/admin/buchungen');
    revalidatePath('/mitglieder/buchungen');
  }
  redirect(`${path}?meldung=${status}`);
}
