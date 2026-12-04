'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, setCourseFavorite } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';

export async function changeCourseFavorite(slug: string, favorite: boolean, returnTo: 'list' | 'favorites' | 'detail') {
  const member = await requireRunaMember();
  const base = '/mitglieder/kursmaterial';
  if (!isMaterialSlug(slug) || typeof favorite !== 'boolean') redirect(base);

  const path = returnTo === 'detail' ? `${base}/${slug}` : base;
  const query = new URLSearchParams();
  if (returnTo === 'favorites') query.set('ansicht', 'favoriten');
  try {
    await setCourseFavorite(member, slug, favorite);
    query.set('favorit', favorite ? 'gemerkt' : 'entfernt');
  } catch (error) {
    console.error('[RUNA NATURA] Lernfavorit konnte nicht geändert werden', error);
    query.set('favorit', 'fehler');
  }
  redirect(`${path}?${query}`);
}
