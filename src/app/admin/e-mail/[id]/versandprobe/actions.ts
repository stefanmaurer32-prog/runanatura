'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { runEmailTransportProbe, type ProbeResult } from '../../../../../lib/email-transport-probe';

export async function startTransportProbe(id: string, _previous: ProbeResult | null, form: FormData): Promise<ProbeResult> {
  const { supabase } = await requireAdminSectionUser();
  const version = form.get('version');
  const scenario = form.get('scenario');
  if (!isLessonId(id) || (version !== 'draft' && version !== 'released')
    || (scenario !== 'accepted' && scenario !== 'throttled' && scenario !== 'rejected' && scenario !== 'timeout')) {
    return { kind: 'issues', issues: ['Wähle eine Fassung und einen Testfall.'] };
  }
  const result = await runEmailTransportProbe(supabase, id, version, scenario).catch(() => ({
    kind: 'issues', issues: ['Die Versandprobe konnte gerade nicht abgeschlossen werden.']
  } as const satisfies ProbeResult));
  if (result.kind === 'transport' && result.logged) revalidatePath(`/admin/e-mail/${id}/versandprobe`);
  return result;
}
