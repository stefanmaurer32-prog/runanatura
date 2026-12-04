
import Link from 'next/link';
import { publicCompassFeatures } from '../lib/runa-compass';
import styles from './mitglieder/members.module.css';
import Newsletter from './newsletter';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

type Offer = {
  id: string;
  title: string | null;
  subtitle: string | null;
  image_url: string | null;
  button_text: string | null;
  button_url: string | null;
  sort_order: number;
  visible: boolean;
};

/* =====================================
   STANDARDINHALTE
===================================== */

const defaultOffers: Offer[] = [
  {
    id: 'naturatelier',
    title: 'Naturatelier',
    subtitle: '',
    image_url: '/images/atelier.png',
    button_text: 'Mehr erfahren →',
    button_url: '/naturatelier',
    sort_order: 1,
    visible: true
  },
  {
    id: 'wegbegleitung',
    title: 'Wegbegleitung',
    subtitle: '',
    image_url: '/images/weg.png',
    button_text: 'Mehr erfahren →',
    button_url: '/wegbegleitung',
    sort_order: 2,
    visible: true
  },
  {
    id: 'seelenschwestern-kreis',
    title: 'Seelenschwestern-Kreis',
    subtitle: 'Demnächst verfügbar',
    image_url: '/images/kreis.png',
    button_text: 'Mehr erfahren →',
    button_url: '/seelenschwestern-kreis',
    sort_order: 3,
    visible: true
  }
];

/* =====================================
   SICHERE VERLINKUNGEN
===================================== */

function safeUrl(value: string | null): string | null {
  if (!value) return null;

  const url = value.trim();

  if (/[\u0000-\u001F\u007F\\]/.test(url)) {
    return null;
  }

  if (url.startsWith('/') && !url.startsWith('//')) {
    return url;
  }

  try {
    const parsed = new URL(url);

    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:'
    ) {
      return url;
    }
  } catch {
    return null;
  }

  return null;
}

/* =====================================
   VERÖFFENTLICHTE INHALTE LADEN
===================================== */

async function getOffers(): Promise<Offer[]> {
  try {
    const url =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      return defaultOffers;
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: 'no-store'
          })
      }
    });

    const { data, error } = await supabase
      .from('cms_published_pages')
      .select('snapshot')
      .eq('slug', '/')
      .maybeSingle();

    if (error) {
      console.error('CMS Startseite:', error.message);
      return defaultOffers;
    }

    if (!data || !Array.isArray(data.snapshot?.sections)) {
      return defaultOffers;
    }

    const sections = data.snapshot.sections as Offer[];

    return sections
      .filter((section) => section.visible !== false)
      .sort((a, b) => a.sort_order - b.sort_order);

  } catch (error) {
    console.error('CMS konnte nicht geladen werden:', error);
    return defaultOffers;
  }
}

/* =====================================
   ÖFFENTLICHE STARTSEITE
===================================== */

export default async function Home() {

  const [offers, compasses] = await Promise.all([getOffers(),publicCompassFeatures()]);

  return (
    <>
      <section className="offers">

        {offers.map((offer) => {

          const href = safeUrl(offer.button_url);
          const image = safeUrl(offer.image_url);

          return (
            <article key={offer.id}>

              {image && (
                href ? (
                  <Link href={href}>
                    <img
                      className="round"
                      src={image}
                      alt={offer.title || ''}
                    />
                  </Link>
                ) : (
                  <img
                    className="round"
                    src={image}
                    alt={offer.title || ''}
                  />
                )
              )}

              <h2>{offer.title}</h2>

              <small className="coming">
                {offer.subtitle || '\u00A0'}
              </small>

              {href && offer.button_text && (
                <Link
                  className="btn"
                  href={href}
                >
                  {offer.button_text}
                </Link>
              )}

            </article>
          );
        })}

      </section>

      {compasses.filter(item=>item.home).map(item=>(
        <section className={`${styles.members} ${styles.profile}`} key={item.href}>
          <h2>{item.title}</h2>
          {item.subtitle && <p>{item.subtitle}</p>}
          <Link href={item.href}>Kompass öffnen</Link>
        </section>
      ))}

      <Newsletter />

    </>
  );
}
