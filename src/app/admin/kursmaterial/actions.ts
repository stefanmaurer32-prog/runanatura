'use server';

import { redirect } from 'next/navigation';

import {
  isMaterialSlug,
  parseMaterialContent,
  requireCourseAdmin,
  saveMaterialDraft,
  setMaterialPublication
} from '../../../lib/runa-courses';

export type SaveMaterialState = { error: string | null };

export async function saveMaterial(
  slug: string,
  revision: number | null,
  _previous: SaveMaterialState,
  form: FormData
): Promise<SaveMaterialState> {
  const member = await requireCourseAdmin();

  if (!isMaterialSlug(slug) || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    return { error: 'Das Material konnte nicht zugeordnet werden.' };
  }

  const content = parseMaterialContent(form);
  if (!content) return { error: 'Überprüfe Titel, Kurzbeschreibung und Inhalt.' };

  try {
    const changed = await saveMaterialDraft(member, slug, revision, content);
    if (!changed) {
      return { error: 'Das Material wurde zwischenzeitlich geändert. Sichere deinen Text und lade die aktuelle Fassung.' };
    }
  } catch (error) {
    console.error('[RUNA NATURA] Kursmaterial konnte nicht gespeichert werden', error);
    return { error: 'Der Entwurf konnte nicht gespeichert werden.' };
  }

  redirect(`/admin/kursmaterial/${slug}?meldung=gespeichert`);
}

export async function changeMaterialVisibility(slug: string, revision: number, form: FormData) {
  const member = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect('/admin/kursmaterial');

  const operation = form.get('operation');
  let status = 'konflikt';

  try {
    if (Number.isSafeInteger(revision) && revision > 0 && revision < 2147483647 && (operation === 'publish' || operation === 'hide')) {
      const publish = operation === 'publish';
      if (await setMaterialPublication(member, slug, revision, publish)) status = publish ? 'veroeffentlicht' : 'ausgeblendet';
    }
  } catch (error) {
    console.error('[RUNA NATURA] Sichtbarkeit des Kursmaterials konnte nicht geändert werden', error);
    status = 'fehler';
  }

  redirect(`/admin/kursmaterial/${slug}?meldung=${status}`);
}
