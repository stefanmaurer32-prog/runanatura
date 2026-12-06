'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { devices, menuIcons, type DeviceNavigation, type MenuNode } from '../../lib/site-navigation';

function memberSelection(items: MenuNode[], pathname: string): { ids: string[]; path: string } | null {
  let selected: { ids: string[]; path: string } | null = null;
  for (const item of items) {
    const path = item.url.split(/[?#]/, 1)[0].replace(/\/$/, '');
    const child = memberSelection(item.children, pathname);
    if (child && (!selected || child.path.length > selected.path.length)) {
      selected = { ids: [item.id, ...child.ids], path: child.path };
    }
    if (path.startsWith('/mitglieder') && (pathname === path || (path !== '/mitglieder' && pathname.startsWith(path + '/')))
        && (!selected || path.length > selected.path.length)) {
      selected = { ids: [item.id], path };
    }
  }
  return selected;
}

export function SiteLinkTree({ items, onNavigate, preview = false, memberPath }: {
  items: MenuNode[]; onNavigate?: () => void; preview?: boolean; memberPath?: string[];
}) {
  const pathname = usePathname();
  if (!items.length) return null;
  return (
    <ul className="site-nav-tree">
      {items.map(item => {
        const exact = pathname === item.url.split(/[?#]/, 1)[0];
        const inMemberPath = memberPath?.[0] === item.id;
        const active = !preview && (memberPath ? inMemberPath && memberPath.length === 1 : exact);
        const current = active ? exact ? 'page' : 'location' : undefined;
        const route = item.url.split(/[?#]/, 1)[0].replace(/\/$/, '');
        const currentLabel = item.label.trim().toLowerCase();
        let labelText = item.label;
        if (route === '/mitglieder/community' && ['community', 'runa natura community'].includes(currentLabel)) labelText = 'Forum';
        if (route === '/mitglieder/kursmaterial' && currentLabel === 'runa lernwelt') labelText = 'Lernwelt';
        if (route === '/mitglieder/natur-kompass' && ['runa natur kompass', 'runa natur-kompass'].includes(currentLabel)) labelText = 'Kompass';
        const label = <>{item.icon !== 'none' && <span className="site-nav-icon" aria-hidden="true">{menuIcons[item.icon][0]}</span>}{labelText}</>;
        return (
          <li key={item.id}>
            <div className="site-nav-entry">
              {preview ? <span className="site-preview-link">{label}</span> : item.url.startsWith('/') ?
                <Link href={item.url} onClick={onNavigate} aria-current={current} className={active ? 'active' : undefined}>{label}</Link> :
                <a href={item.url} onClick={onNavigate}>{label}</a>}
              {item.children.length > 0 && (
                <details className="site-nav-children" open={inMemberPath && memberPath.length > 1 ? true : undefined}>
                  <summary aria-label={`Untermenü ${labelText}`}>▾</summary>
                  <SiteLinkTree items={item.children} onNavigate={onNavigate} preview={preview}
                    memberPath={memberPath ? inMemberPath ? memberPath.slice(1) : [] : undefined} />
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function DeviceLinks({ navigation, area, label, onNavigate }: {
  navigation: DeviceNavigation; area: 'main'|'hamburger'|'footer'|'members'; label: string; onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return devices.map(device => navigation[device][area].length > 0 && (
    <nav key={device} aria-label={label} className={`site-links site-links-${area} site-device-${device}`}>
      <SiteLinkTree items={navigation[device][area]} onNavigate={onNavigate}
        memberPath={area === 'members' && pathname ? memberSelection(navigation[device][area], pathname)?.ids ?? [] : undefined} />
    </nav>
  ));
}
