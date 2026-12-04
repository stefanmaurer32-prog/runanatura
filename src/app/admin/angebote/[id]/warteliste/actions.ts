'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { waitlistModes, waitlistOrders } from '../../../../../lib/waitlist-settings';

function hours(value: FormDataEntryValue | null) {
  return typeof value === 'string' && /^[0-9]{1,3}$/.test(value) ? Number(value) : NaN;
}

export async function saveWaitlistSettings(id: string, revision: number, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) redirect('/admin/angebote');
  const path = `/admin/angebote/${id}/warteliste`;
  const mode = form.get('allocation_mode');
  const order = form.get('queue_order');
  const duration = hours(form.get('hold_hours'));
  const reminderInput = form.get('reminder_hours');
  const reminder = reminderInput === '' ? null : hours(reminderInput);
  if (typeof mode !== 'string' || !Object.hasOwn(waitlistModes, mode) ||
      typeof order !== 'string' || !Object.hasOwn(waitlistOrders, order) ||
      !Number.isInteger(duration) || duration < 1 || duration > 168 ||
      (reminder !== null && (!Number.isInteger(reminder) || reminder < 1 || reminder >= duration)) ||
      !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) redirect(`${path}?meldung=invalid`);

  const settings = {
    allocation_mode: mode, queue_order: order, hold_hours: duration, reminder_hours: reminder,
    pass_on_expiry: form.get('pass_on_expiry') === 'on'
  };
  const table = supabase.from('runa_waitlist_settings');
  const response = revision === 0
    ? await table.insert({ ...settings, offer_id: id }).select('offer_id').single()
    : await table.update({ ...settings, revision: revision + 1 }).eq('offer_id', id)
      .eq('revision', revision).select('offer_id').maybeSingle();
  if (response.error?.code === '23505' || (!response.error && !response.data)) redirect(`${path}?meldung=changed`);
  if (response.error) redirect(`${path}?meldung=unavailable`);
  revalidatePath(path);
  redirect(`${path}?meldung=saved`);
}
