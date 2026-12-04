
import './style.css';
import { publicCompassFeatures } from '../lib/runa-compass';
import Header from './header';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import type { CSSProperties, ReactNode } from 'react';
import {
  getPublishedDesign,
  getDesignVariables,
} from '../lib/design';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const design = await getPublishedDesign();

  return {
    title: `${design.site_name} – ${design.site_claim}`,
    description:
      'Naturatelier, Wegbegleitung und Seelenschwestern-Kreis.',
  };
}

type FooterItem = {
  id: string;
  label: string;
  url: string;
};

const defaultFooter: FooterItem[] = [
  {
    id: 'impressum',
    label: 'Impressum',
    url: '/impressum',
  },
  {
    id: 'kontakt',
    label: 'Kontakt',
    url: '/kontakt',
  },
  {
    id: 'datenschutz',
    label: 'Datenschutz',
    url: '/datenschutz',
  },
  {
    id: 'agb',
    label: 'AGB',
    url: '/agb',
  },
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

async function getFooterNavigation():
  Promise<FooterItem[]> {

  try {
    const url =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      return defaultFooter;
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },

      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: 'no-store',
          }),
      },
    });

    const { data, error } = await supabase
      .from('cms_published_navigation')
      .select('items')
      .eq('location', 'footer')
      .maybeSingle();

    if (
      error ||
      !data ||
      !Array.isArray(data.items)
    ) {
      return defaultFooter;
    }

    return data.items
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
        label: item.label,
        url: item.url,
      }));

  } catch (error) {
    console.error(
      'Footer konnte nicht geladen werden:',
      error
    );

    return defaultFooter;
  }
}

export default async function Layout({
  children,
}: {
  children: ReactNode;
}) {

  const [design, footerNavigation, compasses] =
    await Promise.all([
      getPublishedDesign(),
      getFooterNavigation(),
      publicCompassFeatures(),
    ]);

  const designVariables =
    getDesignVariables(design) as CSSProperties;

  return (
    <html
      lang="de-CH"
      style={designVariables}
    >
      <body>

        {/* DYNAMISCHER HEADER */}

        <Header
          logoUrl={design.logo_url}
          siteName={design.site_name}
          siteClaim={design.site_claim}
          compassNav={compasses.filter(item=>item.navigation)}
        />

        {/* HAUPTINHALT */}

        <main>
          {children}
        </main>

        {/* DYNAMISCHER FOOTER */}

        <footer>

          <div>
            {design.site_name}
            {' · '}
            {design.site_claim}
          </div>

          <Link href="/mitglieder">Mitgliederbereich</Link>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '20px',
              marginTop: '15px',
              marginBottom: '15px',
            }}
          >
            {footerNavigation.map((item) => (
              <Link
                key={item.id}
                href={item.url}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <small>
            © {new Date().getFullYear()}{' '}
            {design.site_name}.
            {' '}Alle Rechte vorbehalten.
          </small>

        </footer>

      </body>
    </html>
  );
}
