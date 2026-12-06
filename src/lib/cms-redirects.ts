import { createClient } from '@supabase/supabase-js';
import { publishedCmsPath } from './site-sitemap';
import { websiteBuiltinPath } from './website-link-review';

export function readCmsRedirectSlug(value: unknown) {
  if (typeof value !== 'string') return null;
  const slug = value.trim().replace(/^\//, '');
  return slug.length <= 100 && publishedCmsPath(slug) ? slug : null;
}

export function canRedirectCmsSource(slug: string) {
  return readCmsRedirectSlug(slug) === slug && !websiteBuiltinPath(`/${slug}`);
}

export async function readPublicCmsRedirect(slug: string) {
  if (process.env.RUNA_SEO_REDIRECTS_ENABLED !== 'true' || !canRedirectCmsSource(slug)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await supabase.from('runa_cms_redirects').select('target_slug,permanent')
      .eq('source_slug', slug).abortSignal(AbortSignal.timeout(1500)).maybeSingle();
    const target = readCmsRedirectSlug(data?.target_slug);
    if (error || !target || target === slug) return null;
    return { target, permanent: data?.permanent === true };
  } catch {
    return null;
  }
}
