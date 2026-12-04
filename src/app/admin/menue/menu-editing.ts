import { menuHasAncestor, menuSiblings, menuUrl, type MenuArea, type MenuItem } from '../../../lib/site-navigation';
import { websitePageSlug } from '../../../lib/website-page-slug';

export type EditArea = MenuArea|'unassigned';
export function assign(items: MenuItem[], id: string, area: MenuArea, enabled: boolean) {
  const item = items.find(row => row.id === id);
  if (!item || Boolean(item.placements[area]) === enabled) return items;
  const order = 1 + Math.max(0, ...menuSiblings(items, area, null).map(row => row.placements[area]!.order));
  return items.map(row => {
    const place = row.placements[area];
    if (row.id === id) {
      const placements = { ...row.placements };
      if (enabled) placements[area] = { parentId: null, order };
      else delete placements[area];
      return { ...row, placements };
    }
    if (!enabled && place?.parentId === id) {
      return { ...row, placements: { ...row.placements, [area]: { ...place, parentId: item.placements[area]?.parentId ?? null } } };
    }
    return row;
  });
}

export function moveArea(items: MenuItem[], id: string, from: EditArea, to: EditArea) {
  if (from === to) return items;
  const original = items.find(item => item.id === id);
  if (!original) return items;
  if (to === 'unassigned') {
    return Object.keys(original.placements).reduce((list, area) => assign(list, id, area as MenuArea, false), items);
  }
  const assigned = assign(items, id, to, true);
  return from === 'unassigned' ? assigned : assign(assigned, id, from, false);
}

export function setPosition(items: MenuItem[], area: MenuArea, id: string, parentId: string | null, beforeId?: string) {
  const item = items.find(row => row.id === id);
  if (!item?.placements[area]) return items;
  const parent = parentId ? items.find(row => row.id === parentId) : null;
  if (parentId && (!parent?.placements[area] || parent.id === id || menuHasAncestor(items, area, parent, id))) return items;
  const siblings = menuSiblings(items, area, parentId).filter(row => row.id !== id).map(row => row.id);
  const target = beforeId ? siblings.indexOf(beforeId) : siblings.length;
  if (target < 0) return items;
  siblings.splice(target, 0, id);
  const order = new Map(siblings.map((value,index) => [value,index+1]));
  return items.map(row => {
    const position = order.get(row.id);
    return position !== undefined ? { ...row, placements: { ...row.placements, [area]: { parentId, order: position } } } : row;
  });
}

export function flattenedMenu(items: MenuItem[], area: EditArea): { item: MenuItem; depth: number }[] {
  if (area === 'unassigned') return items.filter(item => !Object.keys(item.placements).length).map(item => ({ item, depth: 0 }));
  function walk(parentId: string | null, depth: number): { item: MenuItem; depth: number }[] {
    return menuSiblings(items, area as MenuArea, parentId)
      .flatMap(item => [{ item, depth }, ...walk(item.id, depth+1)]);
  }
  return walk(null,0);
}

export function sortUnassigned(items: MenuItem[], id: string, beforeId?: string) {
  const rows = items.filter(item => !Object.keys(item.placements).length);
  const from = rows.findIndex(item => item.id===id);
  if (from < 0) return items;
  const [item] = rows.splice(from,1);
  const to = beforeId ? rows.findIndex(row=>row.id===beforeId) : rows.length;
  if (to < 0) return items;
  rows.splice(to,0,item);
  let position=0;
  return items.map(row=>Object.keys(row.placements).length ? row : rows[position++]);
}
export type MenuPageLink = { label: string; url: string };

export function menuLinkForLabel(label: string, pages: MenuPageLink[]) {
  const slug = websitePageSlug(label);
  if (!slug) return { url: '', published: false };

  const generated = `/${slug}`;
  const internal = pages.filter(page => page.url.startsWith('/') && menuUrl(page.url));
  const matching = new Set(internal.filter(page => websitePageSlug(page.label) === slug).map(page => page.url));
  const publishedUrl = matching.size === 1 ? [...matching][0] : internal.find(page => page.url === generated)?.url;
  return { url: publishedUrl ?? generated, published: Boolean(publishedUrl) };
}
