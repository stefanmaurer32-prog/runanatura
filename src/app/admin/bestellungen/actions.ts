'use server';

import { redirect } from 'next/navigation';
import { isAudioUuid, requireAudioAdmin } from '../../../lib/runa-audio';

export async function manageOrder(id: string, form: FormData) {
  const { supabase } = await requireAudioAdmin();
  const operation = form.get('operation');
  const value = form.get('reference');
  const reference = typeof value === 'string' ? value.trim() : null;
  if (!isAudioUuid(id) || (operation !== 'complete' && operation !== 'cancel')) redirect('/admin/bestellungen');
  if (operation === 'complete' && (form.get('paid') !== 'on' || !reference || reference.length > 120)) {
    redirect('/admin/bestellungen?meldung=bestaetigung');
  }
  const { data, error } = await supabase.rpc('runa_resolve_digital_order', {
    p_id: id, p_operation: operation, p_reference: operation === 'complete' ? reference : null
  });
  const result = !error && ['completed','cancelled','conflict','offer-unavailable','member-unavailable'].includes(data) ? data : 'fehler';
  redirect(`/admin/bestellungen?meldung=${result}`);
}
