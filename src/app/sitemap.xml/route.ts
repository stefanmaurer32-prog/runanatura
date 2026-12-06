import { createClient } from '@supabase/supabase-js';
import { sitemapOrigin, sitemapPaths, sitemapXml } from '../../lib/site-sitemap';

export const dynamic = 'force-dynamic';

export async function GET() {
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (!origin) return new Response(null, { status: 404 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response(null, { status: 503 });

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const slugs: string[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('cms_published_pages').select('slug')
        .order('slug').range(offset, offset + pageSize - 1);
      if (error) return new Response(null, { status: 503 });
      slugs.push(...data.map(page => page.slug));
      if (data.length < pageSize) break;
    }

    return new Response(sitemapXml(origin, sitemapPaths(slugs)), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' }
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
