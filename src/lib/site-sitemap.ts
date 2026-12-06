const alwaysPublicPaths = ['/', '/angebote'] as const;
const reservedCmsSlugs = new Set([
  'admin', 'api', 'angebote', 'buchen', 'lernwerkstatt', 'mitglieder', 'natur-kompass', 'rechtliches'
]);

export function sitemapOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? '');
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function publishedCmsPath(slug: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !reservedCmsSlugs.has(slug) ? `/${slug}` : null;
}

export function sitemapPaths(slugs: string[]) {
  const cmsPaths = slugs.flatMap(slug => {
    const path = publishedCmsPath(slug);
    return path ? [path] : [];
  });
  return [...new Set([...alwaysPublicPaths, ...cmsPaths])].sort();
}

export function canonicalAlternates(path: string | null) {
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (!origin || !path?.startsWith('/')) return undefined;
  const url = new URL(path, origin);
  if (url.origin !== origin) return undefined;
  url.search = '';
  url.hash = '';
  return { canonical: url.href };
}

export function sitemapXml(origin: string, paths: string[]) {
  const urls = paths.map(path => {
    const location = new URL(path, origin).href.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `  <url><loc>${location}</loc></url>`;
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls, '</urlset>', ''].join('\n');
}
