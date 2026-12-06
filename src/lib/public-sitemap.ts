import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { sitemapPaths } from './site-sitemap';

export async function readPublicSitemapPaths(): Promise<string[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const slugs: string[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('cms_published_pages').select('slug')
        .order('slug').range(offset, offset + pageSize - 1);
      if (error) return null;
      slugs.push(...data.map(page => page.slug));
      if (data.length < pageSize) break;
    }
    return sitemapPaths(slugs);
  } catch {
    return null;
  }
}
