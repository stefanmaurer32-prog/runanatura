
import Link from 'next/link';
import CmsFaq from '../../../components/CmsFaq';
import { offerFaqQuestions } from '../../../lib/offer-faq';
import { getPublishedCmsSnapshot } from '../../../lib/published-cms-snapshot';

import { notFound } from 'next/navigation';

import type { Metadata } from 'next';

import { cache } from 'react';

import {

  getPublicOffer,
  formatPrice,
  formatDate,
  formatTime,
  formatDuration,
  formatCancellationPolicy,
  safeOfferImage,
  type PublicSession

} from '../../../lib/public-offers';

import styles from '../angebote.module.css';


export const dynamic = 'force-dynamic';


type Props = {

  params: Promise<{

    slug: string;

  }>;

};


const loadOffer = cache(getPublicOffer);


// ============================================
// SEO
// ============================================

export async function generateMetadata({

  params

}: Props): Promise<Metadata> {

  const { slug } = await params;

  const offer = await loadOffer(slug);

  if (!offer) {

    return {

      title: 'Angebot nicht gefunden – RUNA NATURA'

    };

  }

  return {

    title:

      offer.seo_title ||

      `${offer.title} – RUNA NATURA`,

    description:

      offer.seo_description ||

      offer.short_description ||

      offer.subtitle ||

      'Entdecke die Angebote von RUNA NATURA.'

  };

}


// ============================================
// BUCHUNGSSTATUS
// ============================================

function BookingStatus({

  session

}: {

  session: PublicSession;

}) {

  if (session.booking_state === 'closed') {

    return (

      <div className={styles.bookingClosed}>

        Buchungsfrist abgelaufen

      </div>

    );

  }

  if (session.booking_state === 'not_open') {

    return (

      <div className={styles.bookingNotice}>

        Buchungszeitraum beginnt demnächst

      </div>

    );

  }

  if (session.booking_state === 'disabled') {

    return (

      <div className={styles.bookingNotice}>

        Online-Buchung nicht verfügbar

      </div>

    );

  }

  return (

    <div className={styles.bookingNotice}>

      Online-Buchung folgt

    </div>

  );

}


// ============================================
// TERMINKARTE
// ============================================

function SessionCard({

  session

}: {

  session: PublicSession;

}) {

  const sameDay =

    formatDate(session.starts_at) ===

    formatDate(session.ends_at);

  return (

    <article className={styles.sessionCard}>

      <div className={styles.sessionDetails}>

        <h3>

          {formatDate(session.starts_at)}

        </h3>

        <p>

          {formatTime(session.starts_at)}

          {' – '}

          {!sameDay && (

            <>

              {formatDate(session.ends_at)}

              {', '}

            </>

          )}

          {formatTime(session.ends_at)}

          {' Uhr'}

        </p>

        {session.location && (

          <p>

            📍 {session.location}

          </p>

        )}

        <p>

          Maximal {session.max_participants}

          {' '}Personen

        </p>

      </div>

      <div className={styles.sessionAction}>

        <div className={styles.sessionPrice}>

          {formatPrice(session.price)}

        </div>

        <BookingStatus session={session} />

      </div>

    </article>

  );

}


// ============================================
// ANGEBOTSDETAILSEITE
// ============================================

export default async function AngebotPage({

  params

}: Props) {

  const { slug } = await params;

  const offer = await loadOffer(slug);

  if (!offer) {

    notFound();

  }

  const faq = await getPublishedCmsSnapshot('faq');
  const questions = offerFaqQuestions(faq?.sections ?? [], slug);

  const locationLabel =

    offer.location_type === 'online'

      ? 'Online'

      : offer.location_type === 'hybrid'

        ? 'Vor Ort und online'

        : offer.location || 'Vor Ort';


  const cancellationText =

    formatCancellationPolicy(

      offer.cancellation_policy,

      offer.cancellation_notice_hours

    );


  return (

    <section className={styles.wrapper}>

      <Link

        href="/angebote"

        className={styles.back}

      >

        ← Zurück zu allen Angeboten

      </Link>

      <div className={styles.detailHero}>

        <div>

          <img

            src={safeOfferImage(
              offer.image_url
            )}

            alt={offer.title}

            className={styles.detailImage}

          />

        </div>

        <div>

          <p className={styles.subtitle}>

            {offer.category.icon || '🌿'}

            {' '}

            {offer.category.name}

          </p>

          <h1>{offer.title}</h1>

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

          <div className={styles.price}>

            {formatPrice(offer.price)}

          </div>

          <Link

            href={
              offer.booking_type === 'fixed_date'

                ? '#termine'

                : '/kontakt'
            }

            className={styles.button}

          >

            {offer.booking_type === 'fixed_date'

              ? 'Termine entdecken →'

              : 'Kontakt aufnehmen →'}

          </Link>

        </div>

      </div>


      {/* ANGEBOTSINFORMATIONEN */}

      <div className={styles.detailInfo}>

        <div className={styles.infoBox}>

          <strong>Dauer</strong>

          {formatDuration(
            offer.duration_minutes
          )}

        </div>

        <div className={styles.infoBox}>

          <strong>Teilnehmer</strong>

          Maximal {offer.max_participants}

          {' '}Personen

        </div>

        <div className={styles.infoBox}>

          <strong>Veranstaltungsort</strong>

          {locationLabel}

        </div>

        <div className={styles.infoBox}>

          <strong>Standardpreis</strong>

          {formatPrice(offer.price)}

        </div>

      </div>


      {/* BESCHREIBUNG */}

      {offer.description && (

        <div className={styles.contentBox}>

          <h2>Was dich erwartet</h2>

          <p className={styles.description}>

            {offer.description}

          </p>

        </div>

      )}


      {questions.length > 0 && <section className={styles.contentBox} aria-labelledby="offer-faq">
        <h2 id="offer-faq">Häufige Fragen zum Angebot</h2>
        {questions.map(({ id, question, answer }) => <CmsFaq key={id} question={question} answer={answer}>
          <Link href={`/faq#frage-${encodeURIComponent(id)}`}>Zur Antwort auf der FAQ-Seite</Link>
        </CmsFaq>)}
      </section>}

      {/* INKLUSIVE LEISTUNGEN */}

      {offer.included_services && (

        <div className={styles.contentBox}>

          <h2>Das ist inbegriffen</h2>

          <p className={styles.description}>

            {offer.included_services}

          </p>

        </div>

      )}


      {/* VORAUSSETZUNGEN */}

      {offer.requirements && (

        <div className={styles.contentBox}>

          <h2>Voraussetzungen</h2>

          <p className={styles.description}>

            {offer.requirements}

          </p>

        </div>

      )}


      {/* MITBRINGEN */}

      {offer.what_to_bring && (

        <div className={styles.contentBox}>

          <h2>Was du mitbringen darfst</h2>

          <p className={styles.description}>

            {offer.what_to_bring}

          </p>

        </div>

      )}


      {/* STORNIERUNGSBEDINGUNGEN */}

      <div

        className={styles.contentBox}

        id="stornierungsbedingungen"

      >

        <h2>Stornierungsbedingungen</h2>

        <p className={styles.description}>

          {cancellationText}

        </p>

        {offer.cancellation_policy === 'request' && (

          <Link

            href="/kontakt"

            className={styles.button}

          >

            Kontakt aufnehmen →

          </Link>

        )}

        <p style={{

          marginTop: '18px',

          fontSize: '0.85em',

          lineHeight: 1.6

        }}>

          Weitere Informationen findest du

          in unseren{' '}

          <Link

            href="/agb"

            style={{

              color: 'inherit',

              textDecoration: 'underline'

            }}

          >

            Allgemeinen Geschäftsbedingungen

          </Link>

          .

        </p>

      </div>


      {/* TERMINE */}

      <section

        id="termine"

        className={styles.sessions}

      >

        <h2>Nächste Termine</h2>

        {offer.sessions.length > 0 ? (

          <>

            <p>

              Entdecke die bevorstehenden
              Termine für dieses Angebot.

            </p>

            {offer.sessions.map(session => (

              <SessionCard

                key={session.id}

                session={session}

              />

            ))}

          </>

        ) : (

          <div className={styles.empty}>

            <h3>

              {offer.booking_type === 'fixed_date'

                ? 'Neue Termine folgen'

                : 'Termine nach Vereinbarung'}

            </h3>

            <p>

              Kontaktiere uns gerne für
              weitere Informationen.

            </p>

            <Link

              href="/kontakt"

              className={styles.button}

            >

              Kontakt aufnehmen

            </Link>

          </div>

        )}

      </section>


      {/* KONTAKT */}

      <div className={styles.contactBox}>

        <h2>Hast du Fragen?</h2>

        <p>

          Wir freuen uns auf deine Nachricht
          und begleiten dich gerne auf
          deinem persönlichen Weg.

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
