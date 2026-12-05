'use server';

import { redirect } from 'next/navigation';
import { isMaterialSlug, requireCourseAdmin } from '../../../lib/runa-courses';

export async function setPublicLearningOffer(slug: string, publishedAt: string, show: boolean, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug) || typeof show !== 'boolean' ||
    (show && (form.get('approved') !== 'on' || typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt))))) {
    redirect('/admin/kursmaterial');
  }
  const { data, error } = await supabase.rpc('runa_set_public_learning_offer', {
    p_slug: slug, p_published_at: show ? publishedAt : null, p_show: show
  });
  const status = error ? 'angebot-oeffentlich-fehler' : !data ? 'angebot-oeffentlich-konflikt'
    : show ? 'angebot-oeffentlich-aktiv' : 'angebot-oeffentlich-aus';
  redirect(`/admin/kursmaterial/${slug}?meldung=${status}#oeffentliches-angebot`);
}

export async function setPublicLearningListing(slug: string, publishedAt: string, listed: boolean, form: FormData) {
  const { supabase } = await requireCourseAdmin();
  if (!isMaterialSlug(slug) || typeof listed !== 'boolean' || typeof publishedAt !== 'string'
    || !Number.isFinite(Date.parse(publishedAt)) || (listed && form.get('approved') !== 'on')) {
    redirect('/admin/kursmaterial');
  }
  const { data, error } = await supabase.rpc('runa_set_public_learning_listing', {
    p_slug: slug, p_published_at: publishedAt, p_listed: listed
  });
  const status = error ? 'angebot-oeffentlich-fehler' : !data ? 'angebot-oeffentlich-konflikt'
    : listed ? 'angebot-uebersicht-aktiv' : 'angebot-uebersicht-aus';
  redirect(`/admin/kursmaterial/${slug}?meldung=${status}#oeffentliches-angebot`);
}
