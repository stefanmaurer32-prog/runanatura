'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';

const navigation = [
  { title: 'Start', href: '/' },
  { title: 'Naturatelier', href: '/naturatelier' },
  { title: 'Wegbegleitung', href: '/wegbegleitung' },
  {
    title: 'Seelenschwestern-Kreis',
    href: '/seelenschwestern-kreis'
  },
  {
    title: 'Über Runa Natura',
    href: '/ueber-runa-natura'
  },
  { title: 'Kontakt', href: '/kontakt' }
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      {/* LOGO OBERHALB DER NAVIGATION */}

      <div className="brand">
        <Link href="/">
          <img
            className="logo"
            src="/images/logo.png"
            alt="RUNA NATURA – Zurück zu dir."
          />
        </Link>
      </div>

      {/* HAUPTNAVIGATION */}

      <header>
        <nav aria-label="Hauptnavigation">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                pathname === item.href ? 'active' : ''
              }
            >
              {item.title}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          className="hamb"
          aria-label="Menü öffnen"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          ☰
        </button>
      </header>

      {/* SEITLICHES HAMBURGER-MENÜ */}

      {open && (
        <>
          <div
            className="shade"
            onClick={() => setOpen(false)}
          />

          <aside aria-label="Seitennavigation">

            <button
              type="button"
              className="close"
              aria-label="Menü schliessen"
              onClick={() => setOpen(false)}
            >
              ×
            </button>

            <Link
              href="/"
              onClick={() => setOpen(false)}
            >
              <img
                src="/images/logo.png"
                alt="RUNA NATURA"
              />
            </Link>

            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
              >
                {item.title}
              </Link>
            ))}

            <Link
              href="/newsletter"
              onClick={() => setOpen(false)}
            >
              Newsletter
            </Link>

          </aside>
        </>
      )}
    </>
  );
}

