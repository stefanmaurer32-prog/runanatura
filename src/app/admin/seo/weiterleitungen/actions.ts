'use server';

import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { canRedirectCmsSource, readCmsRedirectSlug } from '../../../../lib/cms-redirects';

const path = '/admin/seo/weiterleitungen';

export async function saveCmsRedirect(existing: string | null, revision: number | null, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const source = readCmsRedirectSlug(existing ?? form.get('source'));
  const target = readCmsRedirectSlug(form.get('target'));
  const permanent = form.get('mode') === 'permanent';
  const active = form.get('active') === 'on';
  if (!source || !target || source === target || !canRedirectCmsSource(source)
      || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    redirect(`${path}?meldung=ungueltig`);
  }

  if (active) {
    const { data, error } = await supabase.from('cms_published_pages').select('slug').in('slug', [source, target]);
    if (error) redirect(`${path}?meldung=fehler`);
    if (!data.some(page => page.slug === target) || data.some(page => page.slug === source)) {
      redirect(`${path}?meldung=seiten`);
    }
  }

  const table = supabase.from('runa_cms_redirects');
  const changes = { target_slug: target, permanent, active };
  const result = revision === null
    ? await table.insert({ source_slug: source, ...changes }).select('source_slug').maybeSingle()
    : await table.update({ ...changes, revision: revision + 1 })
      .eq('source_slug', source).eq('revision', revision).select('source_slug').maybeSingle();

  const status = result.error?.code === '23505' ? 'doppelt'
    : result.error ? 'fehler' : result.data ? 'gespeichert' : 'konflikt';
  redirect(`${path}?meldung=${status}`);
}
