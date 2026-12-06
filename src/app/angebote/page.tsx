
import Link from 'next/link';

import type { Metadata } from 'next';
import { canonicalAlternates } from '../../lib/site-sitemap';
import { hasPublicLearningOffers, publicLearningCatalogPath } from '../../lib/public-learning-offers';

import {

  getPublicOffers,
  type PublicOffer

} from '../../lib/public-offers';

import PublicOfferCard from
  '../../components/PublicOfferCard';

import styles from './angebote.module.css';


export const dynamic = 'force-dynamic';


export function generateMetadata(): Metadata {
  return {
    title: 'Angebote – RUNA NATURA',
    description: 'Entdecke Einzelcoachings, Gruppencoachings, Naturworkshops und den Seelenschwestern-Kreis von RUNA NATURA.',
    alternates: canonicalAlternates('/angebote')
  };
}


export default async function AngebotePage() {

  const learningOffers = hasPublicLearningOffers().catch(() => false);
  let offers: PublicOffer[] = [];

  let loadError = false;

  try {

    offers = await getPublicOffers();

  } catch {

    loadError = true;

  }

  const hasLearningOffers = await learningOffers;
  const categories = Array.from(

    new Map(

      offers.map(offer => [

        offer.category.slug,

        offer.category

      ])

    ).values()

  ).sort(

    (a, b) => a.sort_order - b.sort_order

  );

  return (

    <section className={styles.wrapper}>

      <div className={styles.hero}>

        <h1>Unsere Angebote</h1>
        {hasLearningOffers && <p><Link href={publicLearningCatalogPath}>Zur Runa Lernwerkstatt</Link></p>}


        <p>

          Zeit für dich. Zeit für Natur.
          Zeit für Veränderung.

        </p>

        <p>

          Entdecke unsere Angebote und finde
          den Raum, der dich auf deinem
          persönlichen Weg begleitet.

        </p>

      </div>

      {loadError ? (

        <div className={styles.empty}>

          <h2>

            Unsere Angebote sind momentan
            nicht verfügbar.

          </h2>

          <p>

            Bitte versuche es später erneut
            oder kontaktiere uns persönlich.

          </p>

          <Link

            href="/kontakt"

            className={styles.button}

          >

            Kontakt aufnehmen

          </Link>

        </div>

      ) : offers.length === 0 ? (

        <div className={styles.empty}>

          <h2>Neue Angebote folgen</h2>

          <p>

            Wir freuen uns, dich bald mit
            neuen Angeboten begleiten
            zu dürfen.

          </p>

          <Link

            href="/kontakt"

            className={styles.button}

          >

            Kontakt aufnehmen

          </Link>

        </div>

      ) : (

        <>

          <nav

            className={styles.categoryNav}

            aria-label="Angebotskategorien"

          >

            {categories.map(category => (

              <a

                key={category.slug}

                href={`#${category.slug}`}

              >

                {category.icon || '🌿'}

                {' '}

                {category.name}

              </a>

            ))}

          </nav>

          {categories.map(category => (

            <section

              key={category.slug}

              id={category.slug}

              className={styles.category}

            >

              <h2
                className={styles.categoryTitle}
              >

                {category.icon || '🌿'}

                {' '}

                {category.name}

              </h2>

              <div className={styles.offerGrid}>

                {offers

                  .filter(

                    offer =>

                      offer.category.slug ===
                        category.slug

                  )

                  .map(offer => (

                    <PublicOfferCard

                      key={offer.id}

                      offer={offer}

                    />

                  ))}

              </div>

            </section>

          ))}

        </>

      )}

      <div className={styles.contactBox}>

        <h2>Welcher Weg passt zu dir?</h2>

        <p>

          Gerne begleiten wir dich dabei,
          das passende Angebot für dich
          zu finden.

        </p>

        <Link

          href="/kontakt"

          className={styles.button}

        >

          Kontakt aufnehmen →

        </Link>

      </div>

    </section>

  );

}
