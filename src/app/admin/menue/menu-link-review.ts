import { allDeviceNavigation, areas, menuUrl, type MenuArea, type MenuNode, type SiteMenu } from '../../../lib/site-navigation';
import { createWebsiteLinkReview, type WebsiteRedirectDestination } from '../../../lib/website-link-review';
import { publishedCmsPath } from '../../../lib/site-sitemap';
import type { MenuPageLink } from './menu-editing';

export type MenuLinkIssue = {
  id: string;
  label: string;
  url: string;
  area: MenuArea;
  pageId?: string;
  redirectTo?: string;
};

export function reviewMenuLinks(menu: SiteMenu, published: MenuPageLink[], pages: { id: string; slug: string }[],
  redirects: WebsiteRedirectDestination[] = []
): MenuLinkIssue[] {
  const review = createWebsiteLinkReview(published.map(page => page.url), pages, redirects);
  const visible = new Set<string>();
  const navigation = allDeviceNavigation({ ...menu, items: menu.items.filter(item => menuUrl(item.url)) });

  function collect(nodes: MenuNode[]) {
    for (const node of nodes) {
      visible.add(node.id);
      collect(node.children);
    }
  }
  for (const destinations of Object.values(navigation)) {
    Object.values(destinations).forEach(collect);
  }

  return menu.items.flatMap(item => {
    if (!visible.has(item.id)) return [];
    const issue = review(item.url);
    if (!issue) return [];
    const area = areas.find(area => item.placements[area] && (area !== 'mobile' || menu.mobileMode === 'custom'));
    return area ? [{ id: item.id, label: item.label, area, ...issue }] : [];
  });
}

export function menuRedirectReplacement(issue: MenuLinkIssue) {
  const target = issue.redirectTo;
  if (!target || publishedCmsPath(target.slice(1)) !== target || !issue.url.startsWith('/') || !menuUrl(issue.url)) return null;
  const suffixStart = issue.url.search(/[?#]/);
  const replacement = target + (suffixStart === -1 ? '' : issue.url.slice(suffixStart));
  return menuUrl(replacement) ? replacement : null;
}
