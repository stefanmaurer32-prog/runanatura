
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import BookingForm from '../../../components/BookingForm';
import styles from '../../../components/BookingForm.module.css';

import {
  getPublicOffers,
  formatDate,
  formatTime,
  formatCancellationPolicy
} from '../../../lib/public-offers';

import { createClient } from '@supabase/supabase-js';

// ============================================
// RUNA NATURA
// ÖFFENTLICHE BUCHUNGSSEITE
// ============================================

export const dynamic = 'force-dynamic';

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
// RECHTLICHE DOKUMENTVERSIONEN
// ============================================

const AGB_VERSION = '2026-12-01';
const PRIVACY_VERSION = '2026-12-01';

// ============================================
// BUCHUNGS-API STATUS
// ============================================

const API_ENABLED =
  process.env.BOOKING_API_ENABLED === 'true';

// ============================================
// DATENTYPEN
// ============================================

type PageProps = {
  params: Promise<{
    sessionId: string;
  }>;
};

type SessionAvailability = {
  found: boolean;
  session_id: string;
  max_participants: number;
  booked_participants: number;
  available_places: number;
  sold_out: boolean;
  booking_open: boolean;
  booking_available: boolean;
  waitlist_enabled: boolean;
  waitlist_available: boolean;
};

// ============================================
// UUID ÜBERPRÜFEN
// ============================================

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

// ============================================
// ÖFFENTLICHE SUPABASE-VERBINDUNG
// ============================================

function createPublicClient() {

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Supabase-Konfiguration fehlt.'
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    },
    global: {
      fetch: (url, options) =>
        fetch(url, {
          ...options,
          cache: 'no-store'
        })
    }
  });
}

// ============================================
// VERFÜGBARE PLÄTZE LADEN
// ============================================

async function getAvailability(
  sessionId: string
): Promise<SessionAvailability | null> {

  const supabase = createPublicClient();

  const { data, error } =
    await supabase.rpc(
      'get_session_availability',
      {
        p_session_id: sessionId
      }
    );

  if (error) {
    console.error(
      'RUNA NATURA availability:',
      error.code
    );

    throw new Error(
      'Die Verfügbarkeit konnte nicht geladen werden.'
    );
  }

  if (!data || data.found !== true) {
    return null;
  }

  if (
    data.session_id !== sessionId ||
    !Number.isInteger(data.max_participants) ||
    !Number.isInteger(data.available_places) ||
    data.max_participants < 1 ||
    data.available_places < 0 ||
    data.available_places > data.max_participants ||
    typeof data.booking_open !== 'boolean' ||
    typeof data.waitlist_enabled !== 'boolean'
  ) {
    throw new Error(
      'Ungültige Verfügbarkeitsdaten.'
    );
  }

  return data as SessionAvailability;
}

// ============================================
// SCHWEIZER DATUM VERGLEICHEN
// ============================================

function swissDate(value: string): string {

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(value));
}

// ============================================
// FEHLERANZEIGE
// ============================================

function BookingUnavailable() {

  return (
    <main
      style={{
        maxWidth: '750px',
        margin: '50px auto 80px',
        padding: '20px',
        color: '#293C20'
      }}
    >

      <section
        style={{
          background: 'rgba(255,255,255,0.85)',
          border: '1px solid #B6C0A1',
          borderRadius: '26px',
          padding: '35px 25px',
          textAlign: 'center'
        }}
      >

        <div
          style={{
            fontSize: '48px'
          }}
        >
          🌿
        </div>

        <h1>
          Buchung momentan nicht verfügbar
        </h1>

        <p
          style={{
            lineHeight: 1.8
          }}
        >
          Die Veranstaltungsdaten konnten
          momentan nicht geladen werden.
          Bitte versuche es später erneut.
        </p>

        <Link
          href="/angebote"
          style={{
            display: 'inline-block',
            background: '#536B32',
            color: '#FFFFFF',
            borderRadius: '30px',
            padding: '14px 25px',
            marginTop: '20px',
            textDecoration: 'none'
          }}
        >
          Zurück zu den Angeboten →
        </Link>

        <p
          style={{
            marginTop: '25px'
          }}
        >

          <Link
            href="/kontakt"
            style={{
              color: '#536B32'
            }}
          >
            Kontakt aufnehmen
          </Link>

        </p>

      </section>

    </main>
  );
}

// ============================================
// ÖFFENTLICHE BUCHUNGSSEITE
// ============================================

export default async function BookingPage({
  params
}: PageProps) {

  const { sessionId: rawSessionId } =
    await params;

  if (!isUuid(rawSessionId)) {
    notFound();
  }

  const sessionId =
    rawSessionId.toLowerCase();

  // ==========================================
  // ANGEBOTE UND VERFÜGBARKEIT LADEN
  // ==========================================

  let offers: Awaited<
    ReturnType<typeof getPublicOffers>
  >;

  let availability:
    SessionAvailability | null;

  try {

    [offers, availability] =
      await Promise.all([
        getPublicOffers(),
        getAvailability(sessionId)
      ]);

  } catch (error) {

    console.error(
      'RUNA NATURA booking page:',
      error instanceof Error
        ? error.name
        : 'Unknown error'
    );

    return <BookingUnavailable />;
  }

  // ==========================================
  // PASSENDES ANGEBOT SUCHEN
  // ==========================================

  const offer = offers.find((item) =>
    item.sessions.some(
      (session) => session.id === sessionId
    )
  );

  if (!offer) {
    notFound();
  }

  // ==========================================
  // VERANSTALTUNGSTERMIN SUCHEN
  // ==========================================

  const session = offer.sessions.find(
    (item) => item.id === sessionId
  );

  if (!session || !availability) {
    notFound();
  }

  // ==========================================
  // BUCHUNGSART PRÜFEN
  // ==========================================

  if (offer.booking_type !== 'fixed_date') {
    notFound();
  }

  // ==========================================
  // PREIS PRÜFEN
  // ==========================================

  const unitPrice = Number(session.price);

  if (
    session.price === null ||
    !Number.isFinite(unitPrice) ||
    unitPrice < 0 ||
    offer.currency !== 'CHF'
  ) {
    return <BookingUnavailable />;
  }

  // ==========================================
  // DATUM UND UHRZEIT FORMATIEREN
  // ==========================================

  const sameDay =
    swissDate(session.starts_at) ===
    swissDate(session.ends_at);

  const dateLabel = sameDay
    ? formatDate(session.starts_at)
    : `${formatDate(session.starts_at)} – ${formatDate(session.ends_at)}`;

  const timeLabel = sameDay
    ? `${formatTime(session.starts_at)} – ${formatTime(session.ends_at)} Uhr`
    : `${formatTime(session.starts_at)} Uhr am ersten Tag bis ${formatTime(session.ends_at)} Uhr am letzten Tag`;

  // ==========================================
  // STORNIERUNGSBEDINGUNGEN
  // ==========================================

  const cancellationText =
    formatCancellationPolicy(
      offer.cancellation_policy,
      offer.cancellation_notice_hours
    );

  // ==========================================
  // BUCHUNGSSTATUS
  // ==========================================

  const bookingOpen =
    offer.booking_enabled &&
    session.booking_state === 'open' &&
    availability.booking_open;

  // ==========================================
  // BUCHUNGSFORMULAR ANZEIGEN
  // ==========================================

return (

    <main className={styles.booking}>

      <BookingForm

        key={session.id}

        sessionId={session.id}

        offerTitle={offer.title}

        offerSlug={offer.slug}

        dateLabel={dateLabel}

        timeLabel={timeLabel}

        location={
          session.location ||
          offer.location ||
          null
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

        cancellationText={
          cancellationText
        }

        apiEnabled={API_ENABLED}

        agbVersion={AGB_VERSION}

        privacyVersion={PRIVACY_VERSION}

      />

    </main>

  );
}
