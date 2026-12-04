'use server';

import { redirect } from 'next/navigation';
import { isAudioUuid, requireAudioAdmin } from '../../../../lib/runa-audio';
import { readSoundMetadata, soundTable, validSoundReview } from '../../../../lib/sound-library';

const root='/admin/audio/klangbibliothek';
function result(id:string,message:string):never {
  redirect(`${root}?meldung=${message}#klang-${id}`);
}

export async function saveSoundTrack(id:string,revision:number,form:FormData) {
  const {supabase}=await requireAudioAdmin();
  if (!isAudioUuid(id)||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647) redirect(root);
  const metadata=readSoundMetadata(form);
  if (!metadata) result(id,'ungueltig');
  const reviewed=form.get('reviewed')==='on';
  if (reviewed&&!validSoundReview(metadata)) result(id,'lizenz');
  const {data,error}=await supabase.from(soundTable).update({
    ...metadata,reviewed,archived:form.get('archived')==='on',revision:revision+1
  }).eq('id',id).eq('revision',revision).select('id').maybeSingle();
  result(id,error?'fehler':data?'gespeichert':'konflikt');
}
