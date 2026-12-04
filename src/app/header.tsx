
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '../lib/supabase/client';

type NavigationItem = {
  id: string;
  title: string;
  href: string;
};

type HeaderProps = {
  logoUrl?: string;
  siteName?: string;
  siteClaim?: string;
  compassNav?: { title: string; href: string }[];
};

const defaultNavigation: NavigationItem[] = [
  {
    id: 'start',
    title: 'Start',
    href: '/'
  },
  {
    id: 'naturatelier',
    title: 'Naturatelier',
    href: '/naturatelier'
  },
  {
    id: 'wegbegleitung',
    title: 'Wegbegleitung',
    href: '/wegbegleitung'
  },
  {
    id: 'seelenschwestern',
    title: 'Seelenschwestern-Kreis',
    href: '/seelenschwestern-kreis'
  },
  {
    id: 'ueber',
    title: 'Über Runa Natura',
    href: '/ueber-runa-natura'
  },
  {
    id: 'kontakt',
    title: 'Kontakt',
    href: '/kontakt'
  }
];

function validUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;

  if (
    !value ||
    value !== value.trim() ||
    /[\u0000-\u001f\u007f\\]/.test(value)
  ) {
    return false;
  }

  if (
    value.startsWith('/') &&
    !value.startsWith('//')
  ) {
    return true;
  }

  try {
    const url = new URL(value);

    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export default function Header({
  logoUrl = '/images/logo.png',
  siteName = 'RUNA NATURA',
  siteClaim = 'Zurück zu dir.',
  compassNav = []
}: HeaderProps) {

  const [open, setOpen] = useState(false);

  const [navigation, setNavigation] =
    useState<NavigationItem[]>(defaultNavigation);

  const pathname = usePathname();
  const menu = [...navigation, ...compassNav.filter(item=>!navigation.some(existing=>existing.href===item.href))
    .map(item=>({ ...item,id:'kompass:'+item.href }))];

  const logoAlt = [siteName, siteClaim]
    .filter(Boolean)
    .join(' – ');

  useEffect(() => {
    let active = true;

    async function loadNavigation() {
      try {
        const supabase = createClient();

        const { data, error } = await supabase
          .from('cms_published_navigation')
          .select('items')
          .eq('location', 'header')
          .maybeSingle();

        if (!active) return;

        if (
          error ||
          !data ||
          !Array.isArray(data.items)
        ) {
          return;
        }

        const menu: NavigationItem[] = data.items
          .filter(
            (item: any) =>
              item &&
              typeof item.label === 'string' &&
              item.label.trim() !== '' &&
              validUrl(item.url)
          )
          .sort(
            (a: any, b: any) =>
              (a.sort_order || 0) -
              (b.sort_order || 0)
          )
          .map((item: any) => ({
            id: String(item.id),
            title: item.label,
            href: item.url
          }));

        if (menu.length > 0) {
          setNavigation(menu);
        }
      } catch (error) {
        console.error(
          'Navigation konnte nicht geladen werden:',
          error
        );
      }
    }

    void loadNavigation();

    function refreshNavigation() {
      void loadNavigation();
    }

    window.addEventListener(
      'focus',
      refreshNavigation
    );

    return () => {
      active = false;

      window.removeEventListener(
        'focus',
        refreshNavigation
      );
    };
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      {/* DYNAMISCHES LOGO OBERHALB DER NAVIGATION */}

      <div className="brand">
        <Link href="/">
          <img
            className="logo"
            src={logoUrl}
            alt={logoAlt}
            onError={(event) => {
              const image = event.currentTarget;

              if (
                image.getAttribute('src') !==
                '/images/logo.png'
              ) {
                image.src = '/images/logo.png';
              }
            }}
          />
        </Link>
      </div>

      {/* HAUPTNAVIGATION */}

      <header>
        <nav aria-label="Hauptnavigation">
          {menu.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={
                pathname === item.href
                  ? 'active'
                  : ''
              }
              aria-current={
                pathname === item.href
                  ? 'page'
                  : undefined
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
                src={logoUrl}
                alt={logoAlt}
                onError={(event) => {
                  const image = event.currentTarget;

                  if (
                    image.getAttribute('src') !==
                    '/images/logo.png'
                  ) {
                    image.src = '/images/logo.png';
                  }
                }}
              />
            </Link>

            {menu.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setOpen(false)}
              >
                {item.title}
              </Link>
            ))}

            {!navigation.some(
              (item) => item.href === '/newsletter'
            ) && (
              <Link
                href="/newsletter"
                onClick={() => setOpen(false)}
              >
                Newsletter
              </Link>
            )}

          </aside>
        </>
      )}
    </>
  );
}
