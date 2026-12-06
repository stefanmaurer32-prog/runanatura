import { publishedCmsPath } from './site-sitemap';
import { menuUrl } from './site-navigation';
import { websiteWorkshopIndex } from './website-page-slug';

// These single-segment routes also work without a CMS publication.
const websitePaths = [
  '/', '/angebote', '/lernwerkstatt', '/natur-kompass', '/mitglieder', '/admin',
  '/naturatelier', '/wegbegleitung', '/seelenschwestern-kreis', '/ueber-runa-natura', '/kontakt', '/newsletter'
];

export function websiteBuiltinPath(path: string) {
  return websitePaths.includes(path) || websiteWorkshopIndex(path.slice(1)) !== null;
}

function internalPath(url: string) {
  if (!url.startsWith('/') || !menuUrl(url)) return null;
  const path = new URL(url, 'https://runa.invalid').pathname.replace(/\/+$/, '') || '/';
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

export type WebsiteRedirectDestination = { source: string; target: string };

export function createWebsiteLinkReview(
  publishedUrls: string[],
  pages: { id: string; slug: string }[],
  redirects: WebsiteRedirectDestination[] = []
) {
  const known = new Set([...websitePaths, ...publishedUrls.map(internalPath)]);
  const redirectTargets = new Map(redirects.map(({ source, target }) => [source, target]));
  const pageIds = new Map(pages.map(page => [page.slug === '/' ? '/' : `/${page.slug}`, page.id]));
  return (url: string) => {
    const path = internalPath(url);
    // Dynamic routes, files, anchors and other sites have separate rules.
    if (!path || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) || known.has(path) ||
        websiteWorkshopIndex(path.slice(1)) !== null) return null;
    const redirectTo = redirectTargets.get(path);
    return redirectTo ? { url, redirectTo } : { url, pageId: pageIds.get(path) };
  };
}

export function reviewPublishedCmsLinks(snapshot: unknown, review: ReturnType<typeof createWebsiteLinkReview>) {
  if (!snapshot || typeof snapshot !== 'object' || !('sections' in snapshot) || !Array.isArray(snapshot.sections)) return [];
  return snapshot.sections.flatMap(section => {
    if (!section || typeof section !== 'object' || section.visible === false || typeof section.button_url !== 'string') return [];
    const issue = review(section.button_url.trim());
    if (!issue) return [];
    const label = [section.button_text, section.title, section.section_key]
      .find(value => typeof value === 'string' && value.trim())?.trim() ?? 'CMS-Abschnitt';
    return [{ ...issue, label, sectionId: typeof section.id === 'string' ? section.id : undefined }];
  });
}

export function directWebsiteRedirectUrl(source: string, target: string | undefined) {
  if (!target || publishedCmsPath(target.slice(1)) !== target || !source.startsWith('/') || !menuUrl(source)) return null;
  const suffixStart = source.search(/[?#]/);
  const replacement = target + (suffixStart === -1 ? '' : source.slice(suffixStart));
  return menuUrl(replacement) ? replacement : null;
}
