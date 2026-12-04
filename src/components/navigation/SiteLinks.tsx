'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { devices, menuIcons, type DeviceNavigation, type MenuNode } from '../../lib/site-navigation';

export function SiteLinkTree({ items, onNavigate, preview = false }: {
  items: MenuNode[]; onNavigate?: () => void; preview?: boolean;
}) {
  const pathname = usePathname();
  if (!items.length) return null;
  return (
    <ul className="site-nav-tree">
      {items.map(item => {
        const active = !preview && pathname === item.url.split(/[?#]/,1)[0];
        const label = <>{item.icon !== 'none' && <span className="site-nav-icon" aria-hidden="true">{menuIcons[item.icon][0]}</span>}{item.label}</>;
        return (
          <li key={item.id}>
            <div className="site-nav-entry">
              {preview ? <span className="site-preview-link">{label}</span> : item.url.startsWith('/') ?
                <Link href={item.url} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={active ? 'active' : undefined}>{label}</Link> :
                <a href={item.url} onClick={onNavigate}>{label}</a>}
              {item.children.length > 0 && (
                <details className="site-nav-children">
                  <summary aria-label={`Untermenü ${item.label}`}>▾</summary>
                  <SiteLinkTree items={item.children} onNavigate={onNavigate} preview={preview}/>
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
  return devices.map(device => navigation[device][area].length > 0 && (
    <nav key={device} aria-label={label} className={`site-links site-links-${area} site-device-${device}`}>
      <SiteLinkTree items={navigation[device][area]} onNavigate={onNavigate}/>
    </nav>
  ));
}
