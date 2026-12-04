'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';

function readAmount(value: FormDataEntryValue | null) {
  if (typeof value !== 'string') return null;
  const amount = value.trim().replace(',', '.');
  return /^\d{1,12}(?:\.\d{1,2})?$/.test(amount) ? amount : null;
}

export async function recordRefundEvidence(id: string, revision: number, version: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) redirect('/admin/buchungen');
  const path = `/admin/buchungen/rueckerstattungen/beleg/${id}`;
  const received = readAmount(form.get('received'));
  const previousRefunds = readAmount(form.get('previousRefunds'));
  const note = form.get('note');
  if (received === null || previousRefunds === null || typeof note !== 'string' || note.length > 500 ||
      form.get('attested') !== 'on' || !Number.isInteger(revision) || !/^[a-f0-9]{32}$/.test(version)) {
    redirect(`${path}?meldung=invalid`);
  }
  const { data, error } = await supabase.rpc('runa_record_refund_evidence', {
    p_booking: id, p_revision: revision, p_check_version: version, p_received: received,
    p_previous_refunds: previousRefunds, p_note: note, p_attested: true
  });
  const result = !error && ['saved', 'changed', 'invalid', 'ineligible'].includes(data) ? data : 'unavailable';
  if (result === 'saved') revalidatePath(path);
  redirect(`${path}?meldung=${result}`);
}
