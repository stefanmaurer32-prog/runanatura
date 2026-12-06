import { sitemapOrigin } from '../../lib/site-sitemap';

export const dynamic = 'force-dynamic';

export function GET() {
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (!origin) return new Response(null, { status: 404 });

  const body = ['User-agent: *', 'Disallow:', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
