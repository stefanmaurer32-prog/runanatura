import { allDeviceNavigation, areas, menuUrl, type MenuArea, type MenuNode, type SiteMenu } from '../../../lib/site-navigation';
import { websiteWorkshopIndex } from '../../../lib/website-page-slug';
import type { MenuPageLink } from './menu-editing';

// These single-segment routes also work without an entry in the CMS.
const websitePaths = [
  '/', '/angebote', '/natur-kompass', '/mitglieder', '/admin',
  '/naturatelier', '/wegbegleitung', '/seelenschwestern-kreis', '/ueber-runa-natura', '/kontakt', '/newsletter'
];

export type MenuLinkIssue = {
  id: string;
  label: string;
  url: string;
  area: MenuArea;
  pageId?: string;
};

function internalPath(url: string) {
  if (!url.startsWith('/') || !menuUrl(url)) return null;
  const path = new URL(url, 'https://menu.invalid').pathname.replace(/\/+$/, '') || '/';
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

export function reviewMenuLinks(menu: SiteMenu, published: MenuPageLink[], pages: { id: string; slug: string }[]): MenuLinkIssue[] {
  const known = new Set([...websitePaths, ...published.map(page => internalPath(page.url))]);
  const pageIds = new Map(pages.map(page => [`/${page.slug}`, page.id]));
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
    // Check CMS-style paths. Dynamic routes, file links and other sites have different rules.
    const path = internalPath(item.url);
    if (!path || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) || known.has(path) ||
        websiteWorkshopIndex(path.slice(1)) !== null) return [];
    const area = areas.find(area => item.placements[area] && (area !== 'mobile' || menu.mobileMode === 'custom'));
    return area ? [{ id: item.id, label: item.label, url: item.url, area, pageId: pageIds.get(path) }] : [];
  });
}
