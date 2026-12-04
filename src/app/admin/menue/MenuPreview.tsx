'use client';

import { useState } from 'react';
import { SiteLinkTree } from '../../../components/navigation/SiteLinks';
import { deviceLabels, deviceNavigation, devices, menuAreas, type MenuDevice, type SiteMenu } from '../../../lib/site-navigation';
import styles from './menu.module.css';

export type PackageOption = { id: string; name: string };

export default function MenuPreview({ menu, packages }: { menu: SiteMenu; packages: PackageOption[] }) {
  const [device, setDevice] = useState<MenuDevice>('desktop');
  const [audience, setAudience] = useState('guest');
  const visible = deviceNavigation(menu, device, { member: audience !== 'guest', packages: [audience] });
  const sizes = { desktop: 1200, tablet: 850, phone: 390 };
  return (
    <section className={styles.panel} aria-labelledby="menu-preview">
      <h2 id="menu-preview">Vorschau</h2>
      <div className={styles.controls}>
        <label>Gerät
          <select value={device} onChange={event=>setDevice(event.target.value as MenuDevice)}>
            {devices.map(key=><option key={key} value={key}>{deviceLabels[key]}</option>)}
          </select>
        </label>
        <label>Vorschau als
          <select value={audience} onChange={event=>setAudience(event.target.value)}>
            <option value="guest">Gast</option><option value="member">Mitglied</option>
            {packages.map(pkg=><option value={pkg.id} key={pkg.id}>Mitglied mit {pkg.name}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.preview} style={{ maxWidth: sizes[device] }}>
        {(['main','hamburger','footer','members'] as const).filter(area=>device!=='phone'||area!=='main')
          .filter(area=>audience!=='guest'||area!=='members').map(area=>(
            <section key={area} className={`site-links site-links-${area}`}>
              <h3>{menuAreas[area]}</h3>
              {visible[area].length ? <SiteLinkTree items={visible[area]} preview/> : <p>Keine sichtbaren Menüpunkte.</p>}
            </section>
          ))}
      </div>
    </section>
  );
}
