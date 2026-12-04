import { notFound, redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { readSessionChangeEmailContexts } from '../../../../../../lib/session-change-email';

export default async function SessionChangeEmailRedirect({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const [row] = await readSessionChangeEmailContexts(supabase, null, id);
  if (!row) notFound();
  redirect(`/admin/buchungen/durchfuehrung/${row.session_id}/verschieben/${id}`);
}
