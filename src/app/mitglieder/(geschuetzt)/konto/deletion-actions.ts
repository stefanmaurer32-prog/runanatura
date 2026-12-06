'use server';

import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../lib/runa-member';

export async function requestAccountDeletion(form: FormData) {
  const { supabase, role } = await requireRunaMember();
  if (role !== 'member' || form.get('confirm') !== 'yes') {
    redirect('/mitglieder/konto?loeschung=bestaetigen');
  }
  const { data: reference, error } = await supabase.rpc('runa_request_own_account_closure');
  if (error || reference == null) redirect('/mitglieder/konto?loeschung=fehler');
  redirect(`/mitglieder/konto?loeschung=erfasst&vorgang=${encodeURIComponent(String(reference))}`);
}
