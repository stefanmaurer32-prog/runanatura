'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { usePathname } from 'next/navigation';
import { DeviceLinks } from '../components/navigation/SiteLinks';
import { devices, type DeviceNavigation } from '../lib/site-navigation';

function fallbackLogo(event: SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  if (image.getAttribute('src') !== '/images/logo.png') image.src = '/images/logo.png';
}

export default function Header({
  logoUrl = '/images/logo.png', siteName = 'RUNA NATURA', siteClaim = 'Zurück zu dir.', navigation
}: {
  logoUrl?: string; siteName?: string; siteClaim?: string; navigation: DeviceNavigation;
}) {
  const [open, setOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const toggleButton = useRef<HTMLButtonElement | null>(null);
  const pathname = usePathname();
  const logoAlt = [siteName, siteClaim].filter(Boolean).join(' – ');

  function close() {
    setOpen(false);
    toggleButton.current?.focus();
  }

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);

  return (
    <>
      <div className="brand">
        <Link href="/"><img className="logo" src={logoUrl} alt={logoAlt} onError={fallbackLogo}/></Link>
      </div>
      <header className="site-header">
        <DeviceLinks navigation={navigation} area="main" label="Hauptnavigation"/>
        {devices.map(device => navigation[device].hamburger.length > 0 && (
          <button type="button" key={device} className={`hamb site-device-${device}`}
            aria-label="Menü öffnen" aria-controls={open ? 'site-drawer' : undefined} aria-expanded={open}
            onClick={event => { toggleButton.current = event.currentTarget; setOpen(true); }}>☰</button>
        ))}
      </header>
      {open && (
        <>
          <div className="shade" aria-hidden="true" onClick={close}/>
          <aside aria-label="Seitennavigation" id="site-drawer">
            <button type="button" ref={closeButton} className="close" aria-label="Menü schliessen" onClick={close}>×</button>
            <Link href="/" onClick={close}><img src={logoUrl} alt={logoAlt} onError={fallbackLogo}/></Link>
            <DeviceLinks navigation={navigation} area="hamburger" label="Hamburger-Menü" onNavigate={close}/>
          </aside>
        </>
      )}
    </>
  );
}
