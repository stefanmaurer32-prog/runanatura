
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '../../../lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ============================================
// RUNA NATURA
// BUCHUNGS-API
// ============================================

// Rechtliche Dokumentversionen.
// Vor der öffentlichen Freischaltung
// mit den tatsächlichen Versionen abgleichen.

const AGB_VERSION = '2026-12-01';
const PRIVACY_VERSION = '2026-12-01';

// Öffentliche Buchungen bleiben bis zum
// abschliessenden Sicherheitstest deaktiviert.

const BOOKING_ENABLED =
  process.env.BOOKING_API_ENABLED === 'true';

// ============================================
// ANFRAGEBEGRENZUNG
// ============================================

const RATE_LIMIT = 5;
const RATE_WINDOW = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 10000;
const MAX_BODY_SIZE = 16384;

type RateEntry = {
  count: number;
  expires: number;
};

const rateLimits = new Map<string, RateEntry>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();

  for (const [id, entry] of rateLimits) {
    if (entry.expires <= now) {
      rateLimits.delete(id);
    }
  }

  const existing = rateLimits.get(key);

  if (!existing) {
    if (rateLimits.size >= MAX_TRACKED_KEYS) {
      return false;
    }

    rateLimits.set(key, {
      count: 1,
      expires: now + RATE_WINDOW
    });

    return true;
  }

  if (existing.count >= RATE_LIMIT) {
    return false;
  }

  existing.count += 1;

  return true;
}

// ============================================
// HILFSFUNKTIONEN
// ============================================

function respond(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store'
    }
  });
}

function fail(
  message: string,
  status = 400
) {
  return respond(
    {
      success: false,
      message
    },
    status
  );
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function cleanText(value: unknown): string {
  return typeof value === 'string'
    ? value.trim()
    : '';
}

function isEmail(value: string): boolean {
  return (
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

// ============================================
// ANFRAGEGRÖSSE BEGRENZEN
// ============================================

async function readBody(
  request: NextRequest
): Promise<unknown> {
  if (!request.body) {
    throw new Error('INVALID_BODY');
  }

  const reader = request.body.getReader();

  const decoder = new TextDecoder();

  let size = 0;
  let body = '';

  try {
    while (true) {
      const { done, value } =
        await reader.read();

      if (done) {
        break;
      }

      size += value.byteLength;

      if (size > MAX_BODY_SIZE) {
        await reader.cancel();

        throw new Error('BODY_TOO_LARGE');
      }

      body += decoder.decode(value, {
        stream: true
      });
    }

    body += decoder.decode();

    return JSON.parse(body);

  } finally {
    reader.releaseLock();
  }
}

// ============================================
// ERLAUBTE WEBSITE-URSPRÜNGE
// ============================================

const allowedOrigins = new Set([
  'https://runanatura.onrender.com',
  'https://runanatura.ch',
  'https://www.runanatura.ch',
  'https://runanatura.com',
  'https://www.runanatura.com'
]);

if (process.env.NODE_ENV === 'development') {
  allowedOrigins.add('http://localhost:3000');
}

// ============================================
// ERLAUBTE DATENBANK-FEHLERMELDUNGEN
// ============================================

const bookingErrors: Record<string, number> = {
  'Ungültige Buchungsanfrage.': 400,

  'Bitte einen gültigen Vornamen eingeben.': 400,

  'Bitte einen gültigen Nachnamen eingeben.': 400,

  'Bitte eine gültige E-Mail-Adresse eingeben.': 400,

  'Ungültige Teilnehmerzahl.': 400,

  'Ungültige Telefonnummer.': 400,

  'Die Anmerkung ist zu lang.': 400,

  'Bitte akzeptiere die AGB.': 400,

  'Diese Buchungsanfrage wurde bereits verwendet.': 409,

  'Dieser Termin wurde nicht gefunden.': 404,

  'Dieses Angebot wurde nicht gefunden.': 404,

  'Dieses Angebot ist nicht buchbar.': 409,

  'Dieser Termin ist nicht mehr buchbar.': 409,

  'Die Online-Buchung ist deaktiviert.': 409,

  'Der Buchungszeitraum hat noch nicht begonnen.': 409,

  'Die Buchungsfrist ist abgelaufen.': 409,

  'Die gewünschte Teilnehmerzahl ist zu hoch.': 400,

  'Es sind nicht genügend freie Plätze verfügbar.': 409
};

// ============================================
// API-STATUS
// ============================================

export async function GET() {
  return respond({
    success: true,
    service: 'RUNA NATURA Booking API',
    booking_enabled: BOOKING_ENABLED,
    status: 'online'
  });
}

// ============================================
// BUCHUNG VERARBEITEN
// ============================================

export async function POST(
  request: NextRequest
) {
  try {

    // ========================================
    // FREISCHALTUNG PRÜFEN
    // ========================================

    if (!BOOKING_ENABLED) {
      return fail(
        'Die Online-Buchung ist noch nicht freigeschaltet.',
        503
      );
    }

    // ========================================
    // WEBSITE-URSPRUNG PRÜFEN
    // ========================================

    const origin = request.headers.get('origin');

    if (
      !origin ||
      !allowedOrigins.has(origin)
    ) {
      return fail(
        'Diese Anfrage ist nicht erlaubt.',
        403
      );
    }

    // ========================================
    // CONTENT-TYPE PRÜFEN
    // ========================================

    const contentType =
      request.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase();

    if (contentType !== 'application/json') {
      return fail(
        'Ungültiges Anfrageformat.',
        415
      );
    }

    // ========================================
    // FORMULARDATEN LESEN
    // ========================================

    let parsed: unknown;

    try {
      parsed = await readBody(request);

    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'BODY_TOO_LARGE'
      ) {
        return fail(
          'Die Anfrage ist zu gross.',
          413
        );
      }

      return fail(
        'Die Formulardaten sind ungültig.'
      );
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      return fail(
        'Die Formulardaten sind ungültig.'
      );
    }

    const body =
      parsed as Record<string, unknown>;

    // ========================================
    // DATEN AUFBEREITEN
    // ========================================

    const requestId = body.request_id;
    const sessionId = body.session_id;

    const firstName =
      cleanText(body.first_name);

    const lastName =
      cleanText(body.last_name);

    const email =
      cleanText(body.email).toLowerCase();

    const phone =
      cleanText(body.phone);

    const customerNotes =
      cleanText(body.customer_notes);

    const participants =
      body.participants;

    const agbAccepted =
      body.agb_accepted === true;

    const privacyAccepted =
      body.privacy_accepted === true;

    const joinWaitlist =
      body.join_waitlist === true;

    // ========================================
    // BOT-SCHUTZ: HONEYPOT
    // ========================================

    if (
      body.website !== undefined &&
      body.website !== ''
    ) {
      return fail(
        'Die Anfrage konnte nicht verarbeitet werden.'
      );
    }

    // ========================================
    // BUCHUNGSDATEN PRÜFEN
    // ========================================

    if (!isUuid(requestId)) {
      return fail(
        'Ungültige Buchungsanfrage.'
      );
    }

    if (!isUuid(sessionId)) {
      return fail(
        'Ungültiger Veranstaltungstermin.'
      );
    }

    if (
      firstName.length < 1 ||
      firstName.length > 100
    ) {
      return fail(
        'Bitte gib deinen Vornamen ein.'
      );
    }

    if (
      lastName.length < 1 ||
      lastName.length > 100
    ) {
      return fail(
        'Bitte gib deinen Nachnamen ein.'
      );
    }

    if (!isEmail(email)) {
      return fail(
        'Bitte gib eine gültige E-Mail-Adresse ein.'
      );
    }

    if (phone.length > 50) {
      return fail(
        'Die Telefonnummer ist ungültig.'
      );
    }

    if (customerNotes.length > 2000) {
      return fail(
        'Deine Mitteilung ist zu lang.'
      );
    }

    if (
      typeof participants !== 'number' ||
      !Number.isInteger(participants) ||
      participants < 1 ||
      participants > 10000
    ) {
      return fail(
        'Bitte wähle eine gültige Teilnehmerzahl.'
      );
    }

    if (!agbAccepted) {
      return fail(
        'Bitte akzeptiere die AGB.'
      );
    }

    if (!privacyAccepted) {
      return fail(
        'Bitte bestätige die Kenntnisnahme der Datenschutzerklärung.'
      );
    }

    // ========================================
    // DOKUMENTVERSIONEN PRÜFEN
    // ========================================

    if (
      body.agb_version !== AGB_VERSION ||
      body.privacy_notice_version !== PRIVACY_VERSION
    ) {
      return fail(
        'Die rechtlichen Dokumente wurden aktualisiert. Bitte lade die Seite neu.',
        409
      );
    }

    // ========================================
    // ANFRAGEBEGRENZUNG
    // ========================================

    if (!checkRateLimit(email)) {
      return fail(
        'Zu viele Buchungsanfragen. Bitte versuche es in 15 Minuten erneut.',
        429
      );
    }

    // ========================================
    // SUPABASE SERVERVERBINDUNG
    // ========================================

    const supabase = createAdminClient();

    // ========================================
    // GESCHÜTZTE BUCHUNGSFUNKTION AUFRUFEN
    // ========================================

    const { data, error } =
      await supabase.rpc('create_booking', {

        p_request_id: requestId,

        p_session_id: sessionId,

        p_first_name: firstName,

        p_last_name: lastName,

        p_email: email,

        p_phone: phone || null,

        p_participants: participants,

        p_customer_notes:
          customerNotes || null,

        p_agb_accepted: agbAccepted,

        p_agb_version: AGB_VERSION,

        p_privacy_notice_version:
          PRIVACY_VERSION,

        p_join_waitlist: joinWaitlist

      });

    // ========================================
    // DATENBANKFEHLER VERARBEITEN
    // ========================================

    if (error) {
      const knownError =
        Object.prototype.hasOwnProperty.call(
          bookingErrors,
          error.message
        );

      if (knownError) {
        return fail(
          error.message,
          bookingErrors[error.message]
        );
      }

      console.error(
        'RUNA NATURA booking error:',
        error.code
      );

      return fail(
        'Deine Buchung konnte momentan nicht verarbeitet werden. Bitte versuche es später erneut.',
        500
      );
    }

    // ========================================
    // ERGEBNIS PRÜFEN
    // ========================================

    if (
      !data ||
      data.success !== true
    ) {
      return fail(
        'Die Buchung konnte nicht bestätigt werden.',
        500
      );
    }

    // ========================================
    // ERFOLGREICHE BUCHUNG
    // ========================================

    const waitlisted =
      data.status === 'waitlisted';

    const confirmed =
      data.status === 'confirmed';

    let message =
      'Deine bestehende Buchung wurde gefunden.';

    if (waitlisted) {
      message =
        'Du wurdest erfolgreich auf die Warteliste gesetzt.';
    } else if (confirmed) {
      message =
        'Deine Buchung war erfolgreich.';
    }

    return respond({

      success: true,

      duplicate:
        data.duplicate === true,

      booking_number:
        data.booking_number,

      status:
        data.status,

      payment_status:
        data.payment_status,

      participants:
        data.participants ?? participants,

      total_price:
        data.total_price,

      currency:
        data.currency,

      message

    }, data.duplicate ? 200 : 201);

  } catch (error) {

    console.error(
      'RUNA NATURA booking API:',
      error instanceof Error
        ? error.name
        : 'Unknown error'
    );

    return fail(
      'Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es später erneut.',
      500
    );
  }
}
