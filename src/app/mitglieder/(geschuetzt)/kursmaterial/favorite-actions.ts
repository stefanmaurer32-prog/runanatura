'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, setCourseFavorite } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';

export type CourseFavoriteSource = 'list' | 'favorites' | 'recent' | 'in-progress' | 'completed' | 'detail';

export async function changeCourseFavorite(slug: string, favorite: boolean, returnTo: CourseFavoriteSource, search = '', openOnly = false) {
  const member = await requireRunaMember();
  const base = '/mitglieder/kursmaterial';
  if (!isMaterialSlug(slug) || typeof favorite !== 'boolean') redirect(base);

  const path = returnTo === 'detail' ? `${base}/${slug}` : base;
  const query = new URLSearchParams();
  if (returnTo === 'list' && typeof search === 'string' && search.trim()) query.set('suche', search.slice(0, 120).trim());
  if (returnTo === 'list' && openOnly === true) query.set('zugang', 'offen');
  if (returnTo === 'favorites') query.set('ansicht', 'favoriten');
  if (returnTo === 'recent') query.set('ansicht', 'zuletzt');
  if (returnTo === 'in-progress') query.set('ansicht', 'in-bearbeitung');
  if (returnTo === 'completed') query.set('ansicht', 'abgeschlossen');
  try {
    await setCourseFavorite(member, slug, favorite);
    query.set('favorit', favorite ? 'gemerkt' : 'entfernt');
  } catch (error) {
    console.error('[RUNA NATURA] Lernfavorit konnte nicht geändert werden', error);
    query.set('favorit', 'fehler');
  }
  redirect(`${path}?${query}`);
}
