import { createClient } from '@supabase/supabase-js';
import { publishedCmsPath } from './site-sitemap';
import { websiteBuiltinPath, type WebsiteRedirectDestination } from './website-link-review';

export function readCmsRedirectSlug(value: unknown) {
  if (typeof value !== 'string') return null;
  const slug = value.trim().replace(/^\//, '');
  return slug.length <= 100 && publishedCmsPath(slug) ? slug : null;
}

export function canRedirectCmsSource(slug: string) {
  return readCmsRedirectSlug(slug) === slug && !websiteBuiltinPath(`/${slug}`);
}

function redirectClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  }) : null;
}

export async function readPublicCmsRedirect(slug: string) {
  if (process.env.RUNA_SEO_REDIRECTS_ENABLED !== 'true' || !canRedirectCmsSource(slug)) return null;
  try {
    const supabase = redirectClient();
    if (!supabase) return null;

    const { data, error } = await supabase.from('runa_cms_redirects').select('target_slug,permanent')
      .eq('source_slug', slug).abortSignal(AbortSignal.timeout(1500)).maybeSingle();
    const target = readCmsRedirectSlug(data?.target_slug);
    if (error || !target || target === slug) return null;
    return { target, permanent: data?.permanent === true };
  } catch {
    return null;
  }
}

export async function readPublicCmsRedirects(): Promise<WebsiteRedirectDestination[] | null> {
  if (process.env.RUNA_SEO_REDIRECTS_ENABLED !== 'true') return [];
  try {
    const supabase = redirectClient();
    if (!supabase) return null;

    const redirects: WebsiteRedirectDestination[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('runa_cms_redirects').select('source_slug,target_slug')
        .order('source_slug').range(offset, offset + pageSize - 1).abortSignal(AbortSignal.timeout(1500));
      if (error) return null;

      for (const row of data) {
        const target = readCmsRedirectSlug(row.target_slug);
        if (canRedirectCmsSource(row.source_slug) && target && target !== row.source_slug) {
          redirects.push({ source: `/${row.source_slug}`, target: `/${target}` });
        }
      }
      if (data.length < pageSize) return redirects;
    }
  } catch {
    return null;
  }
}
