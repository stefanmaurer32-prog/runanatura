export const menuAreas = {
  main: 'Hauptnavigation', hamburger: 'Hamburger-Menü', footer: 'Footer-Navigation',
  members: 'Mitgliederbereich', mobile: 'Individuelle Smartphone-Navigation'
} as const;
export type MenuArea = keyof typeof menuAreas;
export const areas = Object.keys(menuAreas) as MenuArea[];

export const deviceLabels = { desktop: 'Desktop', tablet: 'Tablet', phone: 'Smartphone' } as const;
export type MenuDevice = keyof typeof deviceLabels;
export const devices = Object.keys(deviceLabels) as MenuDevice[];

export const mobileModeLabels = {
  merge: 'Hauptnavigation und Hamburger-Menü zusammenführen',
  hamburger: 'Ausschliesslich das konfigurierte Hamburger-Menü anzeigen',
  custom: 'Eine individuelle mobile Navigation verwenden'
} as const;

export const audienceLabels = { all: 'Alle', guest: 'Nur Gäste', member: 'Nur Mitglieder', package: 'Nur mit Mitgliedschaftspaket' } as const;
export const menuIcons = {
  none: ['', 'Kein Symbol'], leaf: ['❧', 'Blatt'], compass: ['✧', 'Kompass'], heart: ['♡', 'Herz'],
  music: ['♫', 'Musik'], book: ['▤', 'Buch'], calendar: ['▦', 'Kalender'], star: ['☆', 'Stern']
} as const;

export type MenuPlacement = { order: number; parentId: string | null };
export type MenuItem = {
  id: string; label: string; url: string; active: boolean; audience: keyof typeof audienceLabels;
  linkMode?: 'label' | 'manual';
  packageId: string | null; devices: MenuDevice[]; icon: keyof typeof menuIcons;
  placements: Partial<Record<MenuArea, MenuPlacement>>;
};
export type SiteMenu = { mobileMode: keyof typeof mobileModeLabels; items: MenuItem[] };
export type MenuNode = Pick<MenuItem,'id'|'label'|'url'|'icon'> & { children: MenuNode[] };
export type DeviceNavigation = Record<MenuDevice, Record<'main'|'hamburger'|'footer'|'members', MenuNode[]>>;
export type MenuViewer = { member: boolean; packages: string[] };
export const emptyMenu: SiteMenu = { mobileMode: 'hamburger', items: [] };
export const menuLimit = 120;
export const menuId = (value: unknown): value is string => typeof value === 'string'
  && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has<T extends object>(values: T, key: unknown): key is keyof T {
  return typeof key === 'string' && Object.hasOwn(values, key);
}

export function menuUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 1400 || /[\s\u0000-\u001f\u007f\\]/u.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

function readItem(raw: unknown): MenuItem | null {
  if (!record(raw) || !menuId(raw.id) || typeof raw.label !== 'string' || !raw.label.trim() || raw.label.trim().length > 100
    || !menuUrl(raw.url) || typeof raw.active !== 'boolean' || !has(audienceLabels, raw.audience) || !has(menuIcons, raw.icon)
    || !Array.isArray(raw.devices) || !raw.devices.length || raw.devices.length > devices.length
    || !raw.devices.every(device => has(deviceLabels, device)) || new Set(raw.devices).size !== raw.devices.length
    || !record(raw.placements) || Object.keys(raw.placements).some(area => !has(menuAreas, area))) return null;
  if (raw.audience === 'package' ? !menuId(raw.packageId) : raw.packageId !== null) return null;
  if (raw.linkMode !== undefined && raw.linkMode !== 'label' && raw.linkMode !== 'manual') return null;
  const placements: MenuItem['placements'] = {};
  for (const area of areas) {
    if (!Object.hasOwn(raw.placements, area)) continue;
    const place = raw.placements[area];
    if (!record(place) || typeof place.order !== 'number' || !Number.isInteger(place.order)
      || place.order < 0 || place.order > 100000 || (place.parentId !== null && !menuId(place.parentId))) return null;
    placements[area] = { order: place.order, parentId: place.parentId };
  }
  return { id: raw.id, label: raw.label.trim(), url: raw.url, active: raw.active, audience: raw.audience,
    packageId: raw.packageId as string | null, devices: raw.devices as MenuDevice[], icon: raw.icon, placements,
    ...(raw.linkMode ? { linkMode: raw.linkMode } : {}) };
}

export function menuHasAncestor(items: MenuItem[], area: MenuArea, item: MenuItem, id: string) {
  const byId = new Map(items.map(row => [row.id, row]));
  const visited = new Set<string>();
  let parentId = item.placements[area]?.parentId;
  while (parentId && !visited.has(parentId)) {
    if (parentId === id) return true;
    visited.add(parentId);
    parentId = byId.get(parentId)?.placements[area]?.parentId;
  }
  return false;
}

export function readSiteMenu(value: unknown, filtered = false): SiteMenu | null {
  if (!record(value) || !has(mobileModeLabels, value.mobileMode) || !Array.isArray(value.items) || value.items.length > menuLimit) return null;
  const items: MenuItem[] = [];
  const ids = new Set<string>();
  for (const raw of value.items) {
    const item = readItem(raw);
    if (!item || ids.has(item.id)) return null;
    ids.add(item.id);
    items.push(item);
  }
  for (const area of areas) {
    const placed = items.filter(item => item.placements[area]);
    const placedIds = new Set(placed.map(item => item.id));
    for (const item of placed) {
      const parent = item.placements[area]?.parentId;
      if (parent && ((!filtered && !placedIds.has(parent)) || menuHasAncestor(placed, area, item, item.id))) return null;
    }
  }
  return { mobileMode: value.mobileMode, items };
}

export function menuSiblings(items: MenuItem[], area: MenuArea, parentId: string | null) {
  return items.filter(item => item.placements[area]?.parentId === parentId)
    .sort((a,b) => a.placements[area]!.order - b.placements[area]!.order || a.id.localeCompare(b.id));
}

export function visibleMenuItem(item: MenuItem, viewer: MenuViewer) {
  if (!item.active) return false;
  switch (item.audience) {
    case 'all': return true;
    case 'guest': return !viewer.member;
    case 'member': return viewer.member;
    case 'package': return viewer.member && viewer.packages.includes(item.packageId ?? '');
  }
}

function tree(items: MenuItem[], area: MenuArea, parentId: string | null = null): MenuNode[] {
  return menuSiblings(items, area, parentId).map(item => ({
    id: item.id, label: item.label, url: item.url, icon: item.icon, children: tree(items, area, item.id)
  }));
}

function urlKey(href: string) {
  const url = new URL(href, 'https://runa-menu.invalid');
  return (href.startsWith('/') ? '' : url.origin) + (url.pathname.replace(/\/+$/, '') || '/') + url.search + url.hash;
}

function mergeTrees(main: MenuNode[], hamburger: MenuNode[]) {
  const seen = new Map<string, MenuNode>();
  const merged: MenuNode[] = [];
  function add(items: MenuNode[], parent: MenuNode[]) {
    for (const item of items) {
      const key = urlKey(item.url);
      let copy = seen.get(key);
      if (!copy) {
        copy = { ...item, children: [] };
        parent.push(copy);
        seen.set(key, copy);
      }
      add(item.children, copy.children);
    }
  }
  add(main, merged);
  add(hamburger, merged);
  return merged;
}

export function deviceNavigation(menu: SiteMenu, device: MenuDevice, viewer?: MenuViewer): DeviceNavigation[MenuDevice] {
  const items = menu.items.filter(item => item.active && item.devices.includes(device) && (!viewer || visibleMenuItem(item, viewer)));
  const main = tree(items, 'main');
  const hamburger = tree(items, 'hamburger');
  return {
    main: device === 'phone' ? [] : main,
    hamburger: device !== 'phone' || menu.mobileMode === 'hamburger' ? hamburger
      : menu.mobileMode === 'custom' ? tree(items, 'mobile') : mergeTrees(main, hamburger),
    footer: tree(items, 'footer'),
    members: viewer && !viewer.member ? [] : tree(items, 'members')
  };
}

export function allDeviceNavigation(menu: SiteMenu): DeviceNavigation {
  return { desktop: deviceNavigation(menu,'desktop'), tablet: deviceNavigation(menu,'tablet'), phone: deviceNavigation(menu,'phone') };
}

export type MenuConfiguration = {
  draft: SiteMenu; published: SiteMenu; previous: SiteMenu | null;
  revision: number; version: number;
};

export function readMenuConfiguration(raw: unknown): MenuConfiguration | null {
  if (!record(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 1
    || typeof raw.version !== 'number' || !Number.isSafeInteger(raw.version) || raw.version < 1) return null;
  const draft = readSiteMenu(raw.draft);
  const published = readSiteMenu(raw.published);
  const previous = raw.previous === null ? null : readSiteMenu(raw.previous);
  if (!draft || !published || (raw.previous !== null && !previous)) return null;
  return { draft, published, previous, revision: raw.revision, version: raw.version };
}
