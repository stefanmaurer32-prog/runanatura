'use server';

import { redirect } from 'next/navigation';
import { getRunaMember } from '../../lib/runa-member';
import { compassSlugValid } from '../../lib/compass-definition';
import { calculateCompassResult } from '../../lib/compass-result';
import { compassTransferLogin, compassTransferPath, holdCompassResult, removeCompassTransfer } from '../../lib/compass-transfer';
import { getPublishedCompass } from '../../lib/runa-compass';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../lib/runa-registration';

export type CompassTransferState = { error?: string };

export async function stageCompassResult(slug:string,revision:number,_previous:CompassTransferState,form:FormData): Promise<CompassTransferState> {
  if (!compassSlugValid(slug)||!Number.isSafeInteger(revision)||revision<1) {
    return {error:'Diese Auswertung konnte nicht vorgemerkt werden.'};
  }
  let destination:string;
  try {
    const compass=await getPublishedCompass(slug);
    if (!compass||compass.audience!=='public'||compass.source_revision!==revision) {
      return {error:'Diese Fassung des Kompasses hat sich geändert. Starte eine neue Auswertung.'};
    }
    const snapshot=calculateCompassResult(compass.definition,form.get('answers'));
    if (!snapshot) return {error:'Prüfe deine Antworten und versuche es erneut.'};
    const member=await getRunaMember();
    const register=!member&&form.get('destination')==='registration'&&getMemberAuthOrigin()&&await getRegistrationDocuments();
    destination=member?compassTransferPath:register?'/mitglieder/registrieren':compassTransferLogin;
    if (!await holdCompassResult(slug,revision,snapshot)) {
      return {error:'Die Auswertung konnte gerade nicht vorgemerkt werden.'};
    }
  } catch {
    return {error:'Die Auswertung konnte gerade nicht vorgemerkt werden. Versuche es erneut.'};
  }
  redirect(destination);
}

export async function discardCompassResult() {
  await removeCompassTransfer();
  const member=await getRunaMember();
  redirect(member?'/mitglieder/kompass-ergebnisse?meldung=verworfen':'/mitglieder/anmelden');
}
