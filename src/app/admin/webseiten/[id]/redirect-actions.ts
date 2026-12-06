'use server';

import { getAdminSectionUser } from '../../../../lib/admin-section-user';
import { readPublicCmsRedirects } from '../../../../lib/cms-redirects';

export async function loadCmsRedirectOptions() {
  if (process.env.RUNA_SEO_REDIRECTS_ENABLED !== 'true' || !(await getAdminSectionUser())) return [];
  return readPublicCmsRedirects();
}
