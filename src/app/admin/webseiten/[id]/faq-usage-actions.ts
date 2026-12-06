'use server';

import { getAdminSectionUser } from '../../../../lib/admin-section-user';
import { faqReferenceIds } from '../../../../lib/cms-faq-catalog';
import { emailFaqQuestionIds } from '../../../../lib/email-faq-links';
import { publishedCmsPath, sitemapOrigin } from '../../../../lib/site-sitemap';

export type FaqPageUsage = { path: string; title: string; questionIds: string[] };

export async function loadFaqPageUsage(): Promise<FaqPageUsage[] | null> {
  const admin = await getAdminSectionUser();
  if (!admin) return null;

  const usage: FaqPageUsage[] = [];
  const batchSize = 100;
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await admin.supabase.from('cms_published_pages').select('slug,snapshot')
      .order('slug').range(offset, offset + batchSize - 1);
    if (error || !data) return null;

    for (const page of data) {
      const path = page.slug === '/' ? '/' : publishedCmsPath(page.slug);
      if (!path || !Array.isArray(page.snapshot?.sections)) continue;
      const questionIds = [...new Set<string>(page.snapshot.sections.flatMap((section: {
        section_type?: string; visible?: boolean; content?: unknown;
      } | null) => section?.section_type === 'faq-reference' && section.visible !== false && typeof section.content === 'string'
        ? faqReferenceIds(section.content) : []))];
      if (questionIds.length) {
        const title = typeof page.snapshot.title === 'string' ? page.snapshot.title.trim() : '';
        usage.push({ path, title: title || path, questionIds });
      }
    }
    if (data.length < batchSize) return usage;
  }
}


export type FaqEmailUsage = FaqPageUsage & { version: 'draft' | 'released' };

export async function loadFaqEmailUsage(): Promise<FaqEmailUsage[] | null> {
  const admin = await getAdminSectionUser();
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (!admin || !origin) return null;

  const usage: FaqEmailUsage[] = [];
  const batchSize = 100;
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await admin.supabase.from('runa_email_templates').select('id,draft,released')
      .is('trashed_at', null).order('id').range(offset, offset + batchSize - 1);
    if (error || !data) return null;
    for (const template of data) {
      const path = `/admin/e-mail/${encodeURIComponent(template.id)}`;
      for (const version of ['draft', 'released'] as const) {
        const snapshot = template[version];
        if (!snapshot) continue;
        const body = typeof snapshot.body === 'string' ? snapshot.body : '';
        const button = typeof snapshot.buttonUrl === 'string' ? snapshot.buttonUrl : '';
        const questionIds = emailFaqQuestionIds(body, button, origin);
        if (!questionIds.length) continue;
        const title = typeof snapshot.title === 'string' ? snapshot.title.trim() : '';
        usage.push({ path, title: title || 'E-Mail-Vorlage', version, questionIds });
      }
    }
    if (data.length < batchSize) return usage;
  }
}
