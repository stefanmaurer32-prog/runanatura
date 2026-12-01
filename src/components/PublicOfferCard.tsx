
import Link from 'next/link';

import {

  type PublicOffer,
  formatPrice,
  formatDate,
  formatDuration,
  safeOfferImage

} from '../lib/public-offers';

import styles from
  '../app/angebote/angebote.module.css';


type Props = {

  offer: PublicOffer;

};


export default function PublicOfferCard({

  offer

}: Props) {

  const nextSession = offer.sessions[0];

  return (

    <article className={styles.offerCard}>

      {offer.featured && (

        <div className={styles.featured}>
          ✦ Besonders empfohlen
        </div>

      )}

      <Link
        href={`/angebote/${offer.slug}`}
      >

        <img

          src={safeOfferImage(
            offer.image_url
          )}

          alt={offer.title}

          className={styles.offerImage}

          loading="lazy"

        />

      </Link>

      <h3>{offer.title}</h3>

      {offer.subtitle && (

        <p className={styles.subtitle}>

          {offer.subtitle}

        </p>

      )}

      {offer.short_description && (

        <p className={styles.description}>

          {offer.short_description}

        </p>

      )}

      <div className={styles.cardInfo}>

        <span>

          {formatDuration(
            offer.duration_minutes
          )}

        </span>

        <span>

          Max. {offer.max_participants}
          {' '}Personen

        </span>

      </div>

      <div className={styles.price}>

        {formatPrice(offer.price)}

      </div>

      {nextSession ? (

        <div className={styles.nextDate}>

          Nächster Termin:

          <br />

          <strong>

            {formatDate(
              nextSession.starts_at
            )}

          </strong>

        </div>

      ) : (

        <p className={styles.nextDate}>

          {offer.booking_type === 'fixed_date'

            ? 'Weitere Termine folgen'

            : 'Termine nach Vereinbarung'}

        </p>

      )}

      <div className={styles.cardActions}>

        <Link

          href={`/angebote/${offer.slug}`}

          className={styles.button}

        >

          Mehr erfahren →

        </Link>

      </div>

    </article>

  );

}
