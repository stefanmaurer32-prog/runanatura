import { readPublicSitemapPaths } from '../../lib/public-sitemap';
import { sitemapOrigin, sitemapXml } from '../../lib/site-sitemap';

export const dynamic = 'force-dynamic';

export async function GET() {
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (!origin) return new Response(null, { status: 404 });

  const paths = await readPublicSitemapPaths();
  if (!paths) return new Response(null, { status: 503 });

  return new Response(sitemapXml(origin, paths), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}
