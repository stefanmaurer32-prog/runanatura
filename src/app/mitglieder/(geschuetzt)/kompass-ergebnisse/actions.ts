'use server';

import { redirect } from 'next/navigation';
import { compassSlugValid } from '../../../../lib/compass-definition';
import { calculateCompassResult, summarizeCompassResult } from '../../../../lib/compass-result';
import { getPublishedCompass } from '../../../../lib/runa-compass';
import { isAudioUuid } from '../../../../lib/runa-audio';
import { requireRunaMember } from '../../../../lib/runa-member';

const root='/mitglieder/kompass-ergebnisse';

export async function saveCompassResult(slug:string,revision:number,form:FormData) {
  const {supabase}=await requireRunaMember();
  const raw=form.get('answers');
  if (!compassSlugValid(slug) || typeof raw!=='string' || raw.length>16000) redirect(root+'?meldung=fehler');
  const compass=await getPublishedCompass(slug);
  if (!compass || compass.source_revision!==revision) redirect(root+'?meldung=konflikt');

  const snapshot=calculateCompassResult(compass.definition,raw);
  const summary=snapshot?summarizeCompassResult(compass.definition,snapshot):null;
  if (!summary) redirect(root+'?meldung=fehler');
  const {error}=await supabase.from('runa_compass_results').insert({slug,source_revision:revision,summary});
  redirect(root+'?meldung='+(error?'fehler':'gespeichert'));
}

export async function removeCompassResult(id:string) {
  const {supabase,user}=await requireRunaMember();
  if (!isAudioUuid(id)) redirect(root);
  const {error}=await supabase.from('runa_compass_results').delete().eq('id',id).eq('user_id',user.id);
  redirect(root+'?meldung='+(error?'fehler':'entfernt'));
}
