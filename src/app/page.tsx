
import Link from 'next/link';
import { isCompassLink, readCompassAlignment } from '../lib/compass-alignment';
import CmsFaqReference from '../components/CmsFaqReference';
import { publicCompassFeatures } from '../lib/runa-compass';
import styles from './mitglieder/members.module.css';
import Newsletter from './newsletter';
import { canonicalAlternates } from '../lib/site-sitemap';
import { cmsPageMetadata } from '../lib/cms-page-seo';
import { getPublishedCmsSnapshot } from '../lib/published-cms-snapshot';
import { getPublishedDesign } from '../lib/design';

export const dynamic = 'force-dynamic';

type Offer = {
  id: string;
  section_type?: string;
  content?: string | null;
  title: string | null;
  subtitle: string | null;
  image_url: string | null;
  button_text: string | null;
  button_url: string | null;
  settings?: { compassAlignment?: unknown } | null;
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
  const snapshot = await getPublishedCmsSnapshot('/');
  if (!snapshot) return defaultOffers;

  return (snapshot.sections as Offer[])
    .filter(section => section && section.visible !== false)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export async function generateMetadata() {
  const [snapshot, design] = await Promise.all([getPublishedCmsSnapshot('/'), getPublishedDesign()]);
  return {
    ...cmsPageMetadata(snapshot, `${design.site_name} – ${design.site_claim}`),
    alternates: canonicalAlternates('/')
  };
}

/* =====================================
   ÖFFENTLICHE STARTSEITE
===================================== */

export default async function Home() {

  const [sections, compasses] = await Promise.all([getOffers(), publicCompassFeatures()]);
  const offers = sections.filter(section => section.section_type !== 'faq-reference');
  const faqReferences = sections.filter(section => section.section_type === 'faq-reference')
    .map(section => section.content).filter(Boolean).join('\n');

  return (
    <>
      {offers.length > 0 && <section className="offers">

        {offers.map((offer) => {

          const href = safeUrl(offer.button_url);
          const image = safeUrl(offer.image_url);
          const alignment = offer.section_type === 'cta' && isCompassLink(href)
            ? readCompassAlignment(offer.settings?.compassAlignment) : undefined;

          return (
            <article key={offer.id} style={alignment ? {
              textAlign: alignment,
              alignItems: alignment === 'left' ? 'flex-start' : alignment === 'right' ? 'flex-end' : 'center',
            } : undefined}>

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

      </section>}

      <CmsFaqReference reference={faqReferences} heading="Häufige Fragen" />

      {compasses.filter(item=>item.home).map(item=>(
        <section className={`${styles.members} ${styles.profile}`} key={item.href} style={{ textAlign: item.homeAlignment }}>
          <h2>{item.title}</h2>
          {item.subtitle && <p>{item.subtitle}</p>}
          <Link href={item.href}>Kompass öffnen</Link>
        </section>
      ))}

      <Newsletter />

    </>
  );
}
