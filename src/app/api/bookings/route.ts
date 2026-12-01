
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '../../../lib/supabase/admin';

// ============================================
// RUNA NATURA
// GESCHÜTZTE BUCHUNGS-API
// MIT VERBINDLICHER PREISPRÜFUNG
// ============================================

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ============================================
// KONFIGURATION
// ============================================

const BOOKING_ENABLED =
  process.env.BOOKING_API_ENABLED === 'true';

const AGB_VERSION = '2026-12-01';
const PRIVACY_VERSION = '2026-12-01';

const MAX_BODY_SIZE = 16 * 1024;

const RATE_LIMIT_WINDOW = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_MAX_ENTRIES = 10000;

// ============================================
// ERLAUBTE WEBSEITEN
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
// RATE LIMIT
// ============================================

type RateLimitEntry = {
  count: number;
  expiresAt: number;
};

const rateLimits =
  new Map<string, RateLimitEntry>();

function checkRateLimit(email: string): boolean {

  const now = Date.now();

  for (const [key, entry] of rateLimits) {

    if (entry.expiresAt <= now) {
      rateLimits.delete(key);
    }

  }

  const current = rateLimits.get(email);

  if (!current) {

    if (rateLimits.size >= RATE_LIMIT_MAX_ENTRIES) {
      return false;
    }

    rateLimits.set(email, {
      count: 1,
      expiresAt: now + RATE_LIMIT_WINDOW
    });

    return true;

  }

  if (current.count >= RATE_LIMIT_MAX) {
    return false;
  }

  current.count += 1;

  return true;

}

// ============================================
// JSON-ANTWORT
// ============================================

function jsonResponse(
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

function errorResponse(
  message: string,
  status = 400,
  code?: string
) {

  return jsonResponse(
    {
      success: false,
      ...(code ? { code } : {}),
      message
    },
    status
  );

}

// ============================================
// UUID PRÜFEN
// ============================================

function isUuid(value: unknown): value is string {

  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );

}

// ============================================
// TEXTE BEREINIGEN
// ============================================

function cleanText(value: unknown): string {

  return typeof value === 'string'
    ? value.trim()
    : '';

}

// ============================================
// E-MAIL PRÜFEN
// ============================================

function isValidEmail(email: string): boolean {

  return (
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );

}

// ============================================
// PREIS PRÜFEN
// ============================================

function isValidPrice(
  value: unknown
): value is number {

  return (

    typeof value === 'number' &&

    Number.isFinite(value) &&

    value >= 0 &&

    value <= 99999999.99 &&

    Number(value.toFixed(2)) === value

  );

}

// ============================================
// ANFRAGEGRÖSSE BEGRENZEN
// ============================================

class BodyTooLargeError extends Error {}

async function readJsonBody(
  request: NextRequest
): Promise<unknown> {

  const contentLength =
    request.headers.get('content-length');

  if (
    contentLength !== null &&
    Number(contentLength) > MAX_BODY_SIZE
  ) {

    throw new BodyTooLargeError();

  }

  if (!request.body) {

    throw new Error('Empty request body');

  }

  const reader = request.body.getReader();

  const chunks: Uint8Array[] = [];

  let totalBytes = 0;

  try {

    while (true) {

      const { done, value } =
        await reader.read();

      if (done) {
        break;
      }

      if (!value) {
        continue;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_SIZE) {

        await reader.cancel().catch(() => {});

        throw new BodyTooLargeError();

      }

      chunks.push(value);

    }

  } finally {

    reader.releaseLock();

  }

  const combined =
    new Uint8Array(totalBytes);

  let offset = 0;

  for (const chunk of chunks) {

    combined.set(chunk, offset);

    offset += chunk.byteLength;

  }

  const text =
    new TextDecoder('utf-8', {
      fatal: true
    }).decode(combined);

  return JSON.parse(text);

}

// ============================================
// ERLAUBTE DATENBANK-FEHLERMELDUNGEN
// ============================================

const validationErrors = new Set([

  'Ungültige Buchungsanfrage.',

  'Bitte einen gültigen Vornamen eingeben.',

  'Bitte einen gültigen Nachnamen eingeben.',

  'Bitte eine gültige E-Mail-Adresse eingeben.',

  'Ungültige Teilnehmerzahl.',

  'Ungültige Telefonnummer.',

  'Die Anmerkung ist zu lang.',

  'Bitte akzeptiere die AGB.',

  'Die rechtlichen Dokumentversionen fehlen oder sind ungültig.',

  'Die gewünschte Teilnehmerzahl ist zu hoch.'

]);

const notFoundErrors = new Set([

  'Dieser Termin wurde nicht gefunden.',

  'Dieses Angebot wurde nicht gefunden.',

  'Dieses Angebot ist nicht buchbar.'

]);

const conflictErrors = new Set([

  'Diese Buchungsanfrage wurde bereits verwendet.',

  'Dieser Termin ist nicht mehr buchbar.',

  'Die Online-Buchung ist deaktiviert.',

  'Der Buchungszeitraum hat noch nicht begonnen.',

  'Die Buchungsfrist ist abgelaufen.',

  'Es sind nicht genügend freie Plätze verfügbar.'

]);

// ============================================
// GET
// API-STATUS ABRUFEN
// ============================================

export async function GET() {

  return jsonResponse({

    success: true,

    service: 'RUNA NATURA Booking API',

    booking_enabled: BOOKING_ENABLED,

    status: 'online'

  });

}

// ============================================
// POST
// BUCHUNG ERSTELLEN
// ============================================

export async function POST(
  request: NextRequest
) {

  // ==========================================
  // BUCHUNGSFUNKTION AKTIV?
  // ==========================================

  if (!BOOKING_ENABLED) {

    return errorResponse(

      'Die Online-Buchung ist momentan noch nicht freigeschaltet.',

      503,

      'BOOKING_DISABLED'

    );

  }

  // ==========================================
  // HERKUNFT DER ANFRAGE PRÜFEN
  // ==========================================

  const origin =
    request.headers.get('origin');

  if (
    !origin ||
    !allowedOrigins.has(origin)
  ) {

    return errorResponse(

      'Diese Buchungsanfrage ist nicht erlaubt.',

      403,

      'INVALID_ORIGIN'

    );

  }

  // ==========================================
  // CONTENT TYPE PRÜFEN
  // ==========================================

  const contentType =
    request.headers
      .get('content-type')
      ?.split(';')[0]
      .trim()
      .toLowerCase();

  if (contentType !== 'application/json') {

    return errorResponse(

      'Ungültiges Anfrageformat.',

      415,

      'INVALID_CONTENT_TYPE'

    );

  }

  // ==========================================
  // JSON EINLESEN
  // ==========================================

  let rawBody: unknown;

  try {

    rawBody =
      await readJsonBody(request);

  } catch (error) {

    if (error instanceof BodyTooLargeError) {

      return errorResponse(

        'Die Buchungsanfrage ist zu gross.',

        413,

        'REQUEST_TOO_LARGE'

      );

    }

    return errorResponse(

      'Die Buchungsanfrage konnte nicht gelesen werden.',

      400,

      'INVALID_JSON'

    );

  }

  if (
    !rawBody ||
    typeof rawBody !== 'object' ||
    Array.isArray(rawBody)
  ) {

    return errorResponse(

      'Ungültige Buchungsanfrage.',

      400

    );

  }

  const body =
    rawBody as Record<string, unknown>;

  // ==========================================
  // HONEYPOT SPAM-SCHUTZ
  // ==========================================

  if (
    body.website !== undefined &&
    body.website !== ''
  ) {

    return errorResponse(

      'Die Buchungsanfrage ist ungültig.',

      400

    );

  }

  // ==========================================
  // BUCHUNGSDATEN EINLESEN
  // ==========================================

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

  const expectedUnitPrice =
    body.expected_unit_price;

  const agbAccepted =
    body.agb_accepted === true;

  const privacyAccepted =
    body.privacy_accepted === true;

  const agbVersion =
    cleanText(body.agb_version);

  const privacyVersion =
    cleanText(body.privacy_notice_version);

  const joinWaitlist =
    body.join_waitlist === true;

  // ==========================================
  // ANFRAGE-ID UND TERMIN-ID PRÜFEN
  // ==========================================

  if (
    !isUuid(requestId) ||
    !isUuid(sessionId)
  ) {

    return errorResponse(

      'Ungültige Buchungsanfrage.',

      400

    );

  }

  // ==========================================
  // VORNAME PRÜFEN
  // ==========================================

  if (
    firstName.length < 1 ||
    firstName.length > 100
  ) {

    return errorResponse(

      'Bitte einen gültigen Vornamen eingeben.',

      400

    );

  }

  // ==========================================
  // NACHNAME PRÜFEN
  // ==========================================

  if (
    lastName.length < 1 ||
    lastName.length > 100
  ) {

    return errorResponse(

      'Bitte einen gültigen Nachnamen eingeben.',

      400

    );

  }

  // ==========================================
  // E-MAIL PRÜFEN
  // ==========================================

  if (!isValidEmail(email)) {

    return errorResponse(

      'Bitte eine gültige E-Mail-Adresse eingeben.',

      400

    );

  }

  // ==========================================
  // TELEFONNUMMER PRÜFEN
  // ==========================================

  if (phone.length > 50) {

    return errorResponse(

      'Ungültige Telefonnummer.',

      400

    );

  }

  // ==========================================
  // MITTEILUNG PRÜFEN
  // ==========================================

  if (customerNotes.length > 2000) {

    return errorResponse(

      'Die Anmerkung ist zu lang.',

      400

    );

  }

  // ==========================================
  // TEILNEHMERZAHL PRÜFEN
  // ==========================================

  if (

    typeof participants !== 'number' ||

    !Number.isInteger(participants) ||

    participants < 1 ||

    participants > 10000

  ) {

    return errorResponse(

      'Ungültige Teilnehmerzahl.',

      400

    );

  }

  // ==========================================
  // NEU: VERBINDLICHEN PREIS PRÜFEN
  // ==========================================

  if (!isValidPrice(expectedUnitPrice)) {

    return errorResponse(

      'Ungültiger Buchungspreis.',

      400,

      'INVALID_PRICE'

    );

  }

  // ==========================================
  // AGB PRÜFEN
  // ==========================================

  if (!agbAccepted) {

    return errorResponse(

      'Bitte akzeptiere die AGB.',

      400

    );

  }

  // ==========================================
  // DATENSCHUTZ PRÜFEN
  // ==========================================

  if (!privacyAccepted) {

    return errorResponse(

      'Bitte bestätige die Kenntnisnahme der Datenschutzerklärung.',

      400

    );

  }

  // ==========================================
  // RECHTLICHE DOKUMENTVERSIONEN
  // ==========================================

  if (

    agbVersion !== AGB_VERSION ||

    privacyVersion !== PRIVACY_VERSION

  ) {

    return errorResponse(

      'Die rechtlichen Dokumente wurden aktualisiert. Bitte lade die Buchungsseite neu.',

      409,

      'LEGAL_VERSION_CHANGED'

    );

  }

  // ==========================================
  // ANFRAGEBEGRENZUNG
  // ==========================================

  if (!checkRateLimit(email)) {

    return errorResponse(

      'Zu viele Buchungsanfragen. Bitte versuche es später erneut.',

      429,

      'RATE_LIMIT_EXCEEDED'

    );

  }

  // ==========================================
  // BUCHUNG IN SUPABASE ERSTELLEN
  // ==========================================

  try {

    const supabase =
      createAdminClient();

    const { data, error } =
      await supabase.rpc(

        'create_booking',

        {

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

          p_join_waitlist: joinWaitlist,

          // NEU: VERBINDLICHE PREISPRÜFUNG

          p_expected_unit_price:
            expectedUnitPrice

        }

      );

    // ========================================
    // DATENBANKFEHLER VERARBEITEN
    // ========================================

    if (error) {

      const message =
        error.message || '';

      // ======================================
      // NEU: PREIS HAT SICH GEÄNDERT
      // ======================================

      if (

        message ===

        'Der Veranstaltungspreis hat sich geändert. Bitte lade die Buchungsseite neu.'

      ) {

        return errorResponse(

          'Der Veranstaltungspreis hat sich geändert. Bitte lade die Buchungsseite neu und überprüfe den aktuellen Preis.',

          409,

          'PRICE_CHANGED'

        );

      }

      // ======================================
      // NEU: UNGÜLTIGER PREIS
      // ======================================

      if (
        message === 'Ungültiger Buchungspreis.'
      ) {

        return errorResponse(

          message,

          400,

          'INVALID_PRICE'

        );

      }

      // ======================================
      // BEKANNTE VALIDIERUNGSFEHLER
      // ======================================

      if (validationErrors.has(message)) {

        return errorResponse(
          message,
          400
        );

      }

      // ======================================
      // TERMIN NICHT GEFUNDEN
      // ======================================

      if (notFoundErrors.has(message)) {

        return errorResponse(
          message,
          404
        );

      }

      // ======================================
      // BUCHUNGSKONFLIKTE
      // ======================================

      if (conflictErrors.has(message)) {

        return errorResponse(
          message,
          409
        );

      }

      // ======================================
      // UNBEKANNTE DATENBANKFEHLER
      // ======================================

      console.error(

        'RUNA NATURA booking database error:',

        error.code || 'UNKNOWN'

      );

      return errorResponse(

        'Die Buchung konnte momentan nicht abgeschlossen werden. Bitte versuche es erneut.',

        500,

        'BOOKING_ERROR'

      );

    }

    // ========================================
    // BUCHUNGSERGEBNIS PRÜFEN
    // ========================================

    if (

      !data ||

      typeof data !== 'object' ||

      data.success !== true ||

      !['confirmed', 'waitlisted'].includes(
        data.status
      ) ||

      !['unpaid', 'not_required'].includes(
        data.payment_status
      ) ||

      !Number.isSafeInteger(
        data.booking_number
      ) ||

      data.booking_number < 1 ||

      typeof data.total_price !== 'number' ||

      !Number.isFinite(data.total_price) ||

      data.total_price < 0 ||

      data.currency !== 'CHF'

    ) {

      console.error(
        'RUNA NATURA invalid booking response'
      );

      return errorResponse(

        'Das Buchungsergebnis konnte nicht bestätigt werden. Bitte wiederhole dieselbe Buchungsanfrage.',

        500,

        'INVALID_BOOKING_RESPONSE'

      );

    }

    // ========================================
    // ERFOLGSMELDUNG
    // ========================================

    const duplicate =
      data.duplicate === true;

    const waitlisted =
      data.status === 'waitlisted';

    const message = waitlisted

      ? 'Du wurdest erfolgreich auf die Warteliste gesetzt.'

      : 'Deine Buchung wurde erfolgreich erstellt.';

    // ========================================
    // BUCHUNGSBESTÄTIGUNG ZURÜCKGEBEN
    // ========================================

    return jsonResponse(

      {

        success: true,

        duplicate,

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

      },

      duplicate ? 200 : 201

    );

  } catch (error) {

    console.error(

      'RUNA NATURA booking API error:',

      error instanceof Error
        ? error.name
        : 'UNKNOWN'

    );

    return errorResponse(

      'Die Buchung konnte momentan nicht abgeschlossen werden. Bitte versuche es später erneut.',

      500,

      'INTERNAL_ERROR'

    );

  }

}
