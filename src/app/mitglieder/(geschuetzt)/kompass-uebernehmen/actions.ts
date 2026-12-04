'use server';

import { redirect } from 'next/navigation';
import { getRunaMember } from '../../../../lib/runa-member';
import { compassTransferLogin, compassTransferPath, currentTransferSummary, readCompassTransfer, removeCompassTransfer } from '../../../../lib/compass-transfer';

export async function acceptCompassTransfer() {
  const member=await getRunaMember();
  if(!member) redirect(compassTransferLogin);
  const pending=await readCompassTransfer();
  if(!pending) redirect(compassTransferPath+'?meldung=abgelaufen');

  let saved=false;
  let used=false;
  try {
    const summary=await currentTransferSummary(pending);
    if(summary) {
      const {supabase,user}=member;
      const {data,error}=await supabase.from('runa_compass_results').upsert({
        id:pending.id,slug:pending.slug,source_revision:pending.revision,summary
      },{onConflict:'id',ignoreDuplicates:true}).select('id').maybeSingle();
      if (!error) {
        if(data) saved=true;
        else {
          const previous=await supabase.from('runa_compass_results').select('id')
            .eq('id',pending.id).eq('user_id',user.id).maybeSingle();
          saved=Boolean(previous.data);
          used=!previous.error&&!previous.data;
        }
      }
    }
  } catch {
    // Keep the pending result for a later attempt.
  }
  if(used) {
    await removeCompassTransfer();
    redirect(compassTransferPath+'?meldung=verwendet');
  }
  if(!saved) redirect(compassTransferPath+'?meldung=fehler');
  await removeCompassTransfer();
  redirect('/mitglieder/kompass-ergebnisse?meldung=uebernommen');
}
