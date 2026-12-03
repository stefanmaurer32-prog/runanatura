'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, setMaterialCompletion } from '../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../lib/runa-member';

export async function changeMaterialProgress(slug: string, version: number, completed: boolean, _form: FormData) {
  const member = await requireRunaMember();
  if (!isMaterialSlug(slug) || !Number.isSafeInteger(version) || version < 1 || version > 2147483647 || typeof completed !== 'boolean') {
    redirect('/mitglieder/kursmaterial');
  }

  let status = 'konflikt';
  try {
    if (await setMaterialCompletion(member, slug, version, completed)) status = completed ? 'erledigt' : 'offen';
  } catch (error) {
    console.error('[RUNA NATURA] Lernfortschritt konnte nicht gespeichert werden', error);
    status = 'fehler';
  }
  redirect(`/mitglieder/kursmaterial/${slug}?meldung=${status}`);
}
