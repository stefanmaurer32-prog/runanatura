
import Link from 'next/link';

import { notFound } from 'next/navigation';

import type { Metadata } from 'next';

import { createClient } from '@supabase/supabase-js';

import BookingForm from '../../../components/BookingForm';

import styles from '../../../components/BookingForm.module.css';

import {

  getPublicOffers,

  formatDate,

  formatTime,

  formatCancellationPolicy

} from '../../../lib/public-offers';

import {

  getCurrentLegalDocuments,

  legalDocumentsAllowBooking,

  formatLegalDocumentDate

} from '../../../lib/legal-documents';


// ============================================
// RUNA NATURA
// ÖFFENTLICHE BUCHUNGSSEITE
// ============================================

export const dynamic = 'force-dynamic';

export const revalidate = 0;


// ============================================
// METADATEN
// ============================================

export const metadata: Metadata = {

  title: 'Deine Buchung | RUNA NATURA',

  description:
    'Buche dein Coaching oder deinen Naturworkshop bei RUNA NATURA.',

  robots: {

    index: false,

    follow: true

  }

};


// ============================================
// ONLINE-BUCHUNG
// ============================================

const API_ENABLED =

  process.env.BOOKING_ENABLED === 'true';


// ============================================
// FARBEN
// ============================================

const colors = {

  green: '#293C20',

  olive: '#536B32',

  sage: '#B6C0A1',

  cream: '#F6F4E7',

  light: '#E5E9D8',

  brown: '#98603C'

};


// ============================================
// TYPEN
// ============================================

interface PageProps {

  params: Promise<{

    sessionId: string;

  }>;

}


interface Availability {

  found: boolean;

  session_id: string;

  max_participants: number;

  available_places: number;

  booking_open: boolean;

  waitlist_enabled: boolean;

}


// ============================================
// UUID PRÜFEN
// ============================================

function isUuid(value: string): boolean {

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    .test(value);

}


// ============================================
// AKTUELLE VERFÜGBARKEIT LADEN
// ============================================

async function getAvailability(

  sessionId: string

): Promise<Availability | null> {

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {

    throw new Error(
      'Supabase configuration missing'
    );

  }

  const supabase = createClient(url, key, {

    auth: {

      autoRefreshToken: false,

      persistSession: false,

      detectSessionInUrl: false

    },

    global: {

      fetch: (input, init) =>

        fetch(input, {

          ...init,

          cache: 'no-store'

        })

    }

  });


  const { data, error } = await supabase.rpc(

    'get_session_availability',

    {

      p_session_id: sessionId

    }

  );


  if (error) {

    console.error(

      '[RUNA NATURA] Availability RPC failed',

      { code: error.code }

    );

    throw new Error(
      'Availability unavailable'
    );

  }


  if (

    !data ||

    typeof data !== 'object' ||

    Array.isArray(data)

  ) {

    throw new Error(
      'Invalid availability response'
    );

  }


  if (data.found === false) {

    return null;

  }


  if (

    data.found !== true ||

    data.session_id !== sessionId ||

    !Number.isInteger(data.max_participants) ||

    data.max_participants < 1 ||

    !Number.isInteger(data.available_places) ||

    data.available_places < 0 ||

    data.available_places > data.max_participants ||

    typeof data.booking_open !== 'boolean' ||

    typeof data.waitlist_enabled !== 'boolean'

  ) {

    throw new Error(
      'Invalid availability data'
    );

  }


  return {

    found: true,

    session_id: data.session_id,

    max_participants: data.max_participants,

    available_places: data.available_places,

    booking_open: data.booking_open,

    waitlist_enabled: data.waitlist_enabled

  };

}


// ============================================
// FEHLERANZEIGE
// ============================================

function BookingUnavailable() {

  return (

    <main className={styles.booking}>

      <section

        style={{

          padding: '40px 25px',

          borderRadius: '24px',

          background: 'rgba(255,255,255,0.85)',

          textAlign: 'center',

          color: colors.green

        }}

      >

        <h1>

          Buchung momentan nicht verfügbar

        </h1>

        <p>

          Die Buchungsinformationen konnten

          momentan nicht geladen werden.

          Bitte versuche es später erneut.

        </p>

        <div

          style={{

            display: 'flex',

            justifyContent: 'center',

            flexWrap: 'wrap',

            gap: '20px',

            marginTop: '30px'

          }}

        >

          <Link href="/angebote">

            Zu unseren Angeboten

          </Link>

          <Link href="/kontakt">

            Kontakt aufnehmen

          </Link>

        </div>

      </section>

    </main>

  );

}


// ============================================
// BUCHUNGSSEITE
// ============================================

export default async function BookingPage({

  params

}: PageProps) {

  const resolvedParams = await params;

  const sessionId =

    resolvedParams.sessionId.toLowerCase();


  // ==========================================
  // 01: TERMIN-ID PRÜFEN
  // ==========================================

  if (!isUuid(sessionId)) {

    notFound();

  }


  // ==========================================
  // 02: DATEN PARALLEL LADEN
  // ==========================================

  const loaded = await Promise.all([

    getPublicOffers(),

    getAvailability(sessionId),

    getCurrentLegalDocuments()

  ]).catch(error => {

    console.error(

      '[RUNA NATURA] Booking page unavailable',

      {

        type: error instanceof Error

          ? error.name

          : 'UnknownError'

      }

    );

    return null;

  });


  if (!loaded) {

    return <BookingUnavailable />;

  }


  const [

    offers,

    availability,

    legalDocuments

  ] = loaded;


  // ==========================================
  // 03: ANGEBOT UND TERMIN FINDEN
  // ==========================================

  const offer = offers.find(item =>

    item.sessions.some(

      session => session.id === sessionId

    )

  );


  if (!offer || !availability) {

    notFound();

  }


  if (offer.booking_type !== 'fixed_date') {

    notFound();

  }


  const session = offer.sessions.find(

    item => item.id === sessionId

  );


  if (!session) {

    notFound();

  }


  // ==========================================
  // 04: PREIS VALIDIEREN
  // ==========================================

  const unitPrice = Number(session.price);


  if (

    session.price === null ||

    session.price === undefined ||

    !Number.isFinite(unitPrice) ||

    unitPrice < 0 ||

    unitPrice > 99999999.99 ||

    Number(unitPrice.toFixed(2)) !== unitPrice ||

    offer.currency !== 'CHF'

  ) {

    return <BookingUnavailable />;

  }


  // ==========================================
  // 05: DATUM UND UHRZEIT FORMATIEREN
  // ==========================================

  const startDate = formatDate(

    session.starts_at

  );

  const endDate = formatDate(

    session.ends_at

  );


  const dateLabel =

    startDate === endDate

      ? startDate

      : `${startDate} – ${endDate}`;


  const timeLabel =

    `${formatTime(session.starts_at)} – ${formatTime(session.ends_at)} Uhr`;


  // ==========================================
  // 06: STORNIERUNGSBEDINGUNGEN
  // ==========================================

  const cancellationText =

    formatCancellationPolicy(offer);


  // ==========================================
  // 07: RECHTLICHE DOKUMENTE PRÜFEN
  // ==========================================

  const agb = legalDocuments.agb;

  const privacy = legalDocuments.privacy;


  const legalReady =

    legalDocumentsAllowBooking(

      legalDocuments

    );


  const documentsComplete =

    legalDocuments.documents_complete &&

    agb !== null &&

    privacy !== null;


  const agbVersion =

    agb?.version || '';


  const privacyVersion =

    privacy?.version || '';


  // ==========================================
  // 08: BUCHUNGSFREIGABE BERECHNEN
  // ==========================================

  const bookingOpen =

    offer.booking_enabled === true &&

    session.booking_state === 'open' &&

    availability.booking_open === true;


  // Buchung nur erlauben, wenn die API
  // und die rechtlichen Dokumente
  // freigegeben sind.

  const apiEnabled =

    API_ENABLED &&

    legalReady;


  // ==========================================
  // 09: BUCHUNGSSEITE ANZEIGEN
  // ==========================================

  return (

    <main className={styles.booking}>


      {/* Navigation */}

      <div

        style={{

          marginBottom: '24px'

        }}

      >

        <Link

          href={`/angebote/${offer.slug}`}

          style={{

            color: colors.olive,

            textDecoration: 'none',

            fontSize: '14px'

          }}

        >

          ← Zurück zum Angebot

        </Link>

      </div>


      {/* Überschrift */}

      <header

        style={{

          textAlign: 'center',

          marginBottom: '35px'

        }}

      >

        <h1

          style={{

            color: colors.green,

            marginBottom: '15px'

          }}

        >

          Deine Buchung

        </h1>

        <p

          style={{

            color: colors.olive,

            lineHeight: 1.8

          }}

        >

          Nimm dir Zeit für dich und

          deinen persönlichen Weg.

        </p>

      </header>


      {/* Fehlende rechtliche Dokumente */}

      {!documentsComplete && (

        <section

          role="alert"

          style={{

            background: colors.cream,

            border: `1px solid ${colors.sage}`,

            borderRadius: '18px',

            padding: '22px',

            marginBottom: '25px',

            color: colors.brown

          }}

        >

          <strong>

            Online-Buchung momentan nicht verfügbar

          </strong>

          <p

            style={{

              lineHeight: 1.8,

              marginBottom: 0

            }}

          >

            Die rechtlichen Informationen

            sind momentan nicht vollständig

            verfügbar. Bitte kontaktiere uns

            bei Fragen zu diesem Angebot.

          </p>

        </section>

      )}


      {/* Testdokumente oder fehlende Freigabe */}

      {documentsComplete && !legalReady && (

        <section

          role="status"

          style={{

            background: colors.light,

            border: `1px solid ${colors.sage}`,

            borderRadius: '18px',

            padding: '22px',

            marginBottom: '25px',

            color: colors.green

          }}

        >

          <strong>

            Online-Buchung folgt

          </strong>

          <p

            style={{

              lineHeight: 1.8,

              marginBottom: 0

            }}

          >

            Unser Buchungssystem befindet

            sich noch in Vorbereitung.

            Eine verbindliche Online-Buchung

            ist momentan nicht möglich.

          </p>

        </section>

      )}


      {/* Buchungsformular */}

      <BookingForm

        sessionId={sessionId}

        offerTitle={offer.title}

        offerSlug={offer.slug}

        dateLabel={dateLabel}

        timeLabel={timeLabel}

        location={

          session.location ||

          offer.location ||

          undefined

        }

        unitPrice={unitPrice}

        maxParticipants={

          availability.max_participants

        }

        availablePlaces={

          availability.available_places

        }

        bookingOpen={bookingOpen}

        waitlistEnabled={

          availability.waitlist_enabled

        }

        cancellationText={cancellationText}

        apiEnabled={apiEnabled}

        agbVersion={agbVersion}

        privacyVersion={privacyVersion}

      />


      {/* Aktuelle Dokumentinformationen */}

      {documentsComplete && agb && privacy && (

        <section

          style={{

            marginTop: '30px',

            padding: '25px',

            borderRadius: '24px',

            background: 'rgba(255,255,255,0.85)',

            border: `1px solid ${colors.sage}`,

            color: colors.green

          }}

        >

          <h2

            style={{

              marginTop: 0,

              fontSize: '20px'

            }}

          >

            Rechtliche Informationen

          </h2>

          <p

            style={{

              fontSize: '14px',

              lineHeight: 1.8

            }}

          >

            Für deine Buchung gelten die

            jeweils bestätigten Versionen

            unserer rechtlichen Dokumente.

          </p>


          {/* AGB */}

          <div

            style={{

              padding: '18px 0',

              borderBottom:

                `1px solid ${colors.light}`

            }}

          >

            <strong>

              Allgemeine Geschäftsbedingungen

            </strong>

            <p

              style={{

                fontSize: '13px',

                lineHeight: 1.8,

                marginBottom: '8px'

              }}

            >

              Version: {agb.version}

              <br />

              Veröffentlicht am: {

                formatLegalDocumentDate(

                  agb.published_at

                )

              }

            </p>

            {agb.is_test && (

              <p

                style={{

                  color: colors.brown,

                  fontSize: '13px'

                }}

              >

                Testdokument – noch nicht

                für verbindliche Buchungen freigegeben.

              </p>

            )}

            <Link

              href={agb.url}

              target="_blank"

              rel="noopener noreferrer"

              style={{

                color: colors.olive

              }}

            >

              AGB lesen →

            </Link>

          </div>


          {/* Datenschutz */}

          <div

            style={{

              paddingTop: '18px'

            }}

          >

            <strong>

              Datenschutzerklärung

            </strong>

            <p

              style={{

                fontSize: '13px',

                lineHeight: 1.8,

                marginBottom: '8px'

              }}

            >

              Version: {privacy.version}

              <br />

              Veröffentlicht am: {

                formatLegalDocumentDate(

                  privacy.published_at

                )

              }

            </p>

            {privacy.is_test && (

              <p

                style={{

                  color: colors.brown,

                  fontSize: '13px'

                }}

              >

                Testdokument – noch nicht

                für verbindliche Buchungen freigegeben.

              </p>

            )}

            <Link

              href={privacy.url}

              target="_blank"

              rel="noopener noreferrer"

              style={{

                color: colors.olive

              }}

            >

              Datenschutzerklärung lesen →

            </Link>

          </div>

        </section>

      )}


      {/* Kontakt */}

      <div

        style={{

          marginTop: '35px',

          textAlign: 'center',

          color: colors.olive,

          fontSize: '14px',

          lineHeight: 1.8

        }}

      >

        Hast du Fragen zu deiner Buchung?

        {' '}

        <Link href="/kontakt">

          Wir sind gerne für dich da.

        </Link>

      </div>


    </main>

  );

}
