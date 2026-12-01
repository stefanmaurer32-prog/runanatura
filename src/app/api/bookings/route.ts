
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '../../../lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ============================================
// RUNA NATURA
// BUCHUNGS-API
// ============================================

const BOOKING_ENABLED =
  process.env.BOOKING_ENABLED === 'true';

const MAX_BODY_SIZE = 16 * 1024;

const RATE_LIMIT_WINDOW = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_MAX_ENTRIES = 10000;


// ============================================
// ERLAUBTE DOMAINS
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

const rateLimit = new Map<
  string,
  {
    count: number;
    expiresAt: number;
  }
>();

function checkRateLimit(key: string): boolean {

  const now = Date.now();

  for (const [entryKey, entry] of rateLimit) {

    if (entry.expiresAt <= now) {

      rateLimit.delete(entryKey);

    }

  }

  const current = rateLimit.get(key);

  if (!current) {

    if (rateLimit.size >= RATE_LIMIT_MAX_ENTRIES) {

      return false;

    }

    rateLimit.set(key, {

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
// API-ANTWORTEN
// ============================================

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {

  return NextResponse.json(data, {

    status,

    headers: {

      'Cache-Control': 'no-store',

      'X-Content-Type-Options': 'nosniff'

    }

  });

}


function errorResponse(

  message: string,

  status = 400,

  code?: string

) {

  return jsonResponse({

    success: false,

    ...(code ? { code } : {}),

    message

  }, status);

}


// ============================================
// EINGABEN VALIDIEREN
// ============================================

function isUuid(value: unknown): value is string {

  return (

    typeof value === 'string' &&

    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value)

  );

}


function cleanText(value: unknown): string {

  return typeof value === 'string'

    ? value.trim()

    : '';

}


function isValidEmail(value: string): boolean {

  return (

    value.length > 0 &&

    value.length <= 254 &&

    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

  );

}


function isValidPrice(value: unknown): value is number {

  return (

    typeof value === 'number' &&

    Number.isFinite(value) &&

    value >= 0 &&

    value <= 99999999.99 &&

    Number(value.toFixed(2)) === value

  );

}


function isValidVersion(value: string): boolean {

  return (

    value.length >= 1 &&

    value.length <= 100

  );

}


// ============================================
// REQUEST-GRÖSSE BEGRENZEN
// ============================================

class BodyTooLargeError extends Error {}


async function readJsonBody(

  request: NextRequest

): Promise<unknown> {

  const contentLength =
    request.headers.get('content-length');

  if (

    contentLength &&

    Number(contentLength) > MAX_BODY_SIZE

  ) {

    throw new BodyTooLargeError();

  }

  if (!request.body) {

    throw new Error('Empty request body');

  }

  const reader = request.body.getReader();

  const chunks: Uint8Array[] = [];

  let totalSize = 0;

  try {

    while (true) {

      const { done, value } = await reader.read();

      if (done) break;

      if (value) {

        totalSize += value.byteLength;

        if (totalSize > MAX_BODY_SIZE) {

          await reader.cancel();

          throw new BodyTooLargeError();

        }

        chunks.push(value);

      }

    }

  } finally {

    reader.releaseLock();

  }

  const combined = new Uint8Array(totalSize);

  let offset = 0;

  for (const chunk of chunks) {

    combined.set(chunk, offset);

    offset += chunk.byteLength;

  }

  const text = new TextDecoder(

    'utf-8',

    { fatal: true }

  ).decode(combined);

  return JSON.parse(text);

}


// ============================================
// DATENBANKFEHLER VERARBEITEN
// ============================================

function handleBookingError(message: string) {

  // Preis wurde geändert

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


  // Ungültiger Preis

  if (message === 'Ungültiger Buchungspreis.') {

    return errorResponse(

      message,

      400,

      'INVALID_PRICE'

    );

  }


  // AGB oder Datenschutz aktualisiert

  if (

    message ===
      'Die AGB wurden aktualisiert. Bitte lade die Buchungsseite neu.'

    ||

    message ===
      'Die Datenschutzerklärung wurde aktualisiert. Bitte lade die Buchungsseite neu.'

  ) {

    return errorResponse(

      message,

      409,

      'LEGAL_VERSION_CHANGED'

    );

  }


  // Buchungsmodus und Dokumentensicherheit

  const unavailableErrors = new Set([

    'Die Online-Buchung ist deaktiviert.',

    'Es sind momentan nur Testbuchungen erlaubt.',

    'Testbuchungen sind im Produktivbetrieb nicht erlaubt.',

    'Ungültiger Buchungsmodus.',

    'Die rechtlichen Dokumente sind nicht vollständig verfügbar.',

    'Testdokumente sind für produktive Buchungen nicht erlaubt.'

  ]);

  if (unavailableErrors.has(message)) {

    return errorResponse(

      'Die Online-Buchung steht momentan nicht zur Verfügung. Bitte versuche es später erneut.',

      503,

      'BOOKING_DISABLED'

    );

  }


  // Ungültige Eingaben

  const validationErrors = new Set([

    'Ungültige Buchungsanfrage.',

    'Bitte einen gültigen Vornamen eingeben.',

    'Bitte einen gültigen Nachnamen eingeben.',

    'Bitte eine gültige E-Mail-Adresse eingeben.',

    'Ungültige Teilnehmerzahl.',

    'Ungültige Telefonnummer.',

    'Die Anmerkung ist zu lang.',

    'Bitte akzeptiere die AGB.',

    'Bitte bestätige die Kenntnisnahme der Datenschutzerklärung.',

    'Die rechtlichen Dokumentversionen fehlen oder sind ungültig.',

    'Die gewünschte Teilnehmerzahl ist zu hoch.'

  ]);

  if (validationErrors.has(message)) {

    return errorResponse(

      message,

      400,

      'VALIDATION_ERROR'

    );

  }


  // Angebot oder Termin nicht vorhanden

  const notFoundErrors = new Set([

    'Dieser Termin wurde nicht gefunden.',

    'Dieses Angebot wurde nicht gefunden.',

    'Dieses Angebot ist nicht buchbar.'

  ]);

  if (notFoundErrors.has(message)) {

    return errorResponse(

      message,

      404,

      'BOOKING_NOT_FOUND'

    );

  }


  // Doppelte Anfrage mit abweichenden Daten

  if (

    message ===
    'Diese Buchungsanfrage wurde bereits verwendet.'

  ) {

    return errorResponse(

      message,

      409,

      'REQUEST_CONFLICT'

    );

  }


  // Buchungskonflikte

  const conflictErrors = new Set([

    'Dieser Termin ist nicht mehr buchbar.',

    'Der Buchungszeitraum hat noch nicht begonnen.',

    'Die Buchungsfrist ist abgelaufen.',

    'Es sind nicht genügend freie Plätze verfügbar.'

  ]);

  if (conflictErrors.has(message)) {

    return errorResponse(

      message,

      409,

      'BOOKING_CONFLICT'

    );

  }

  return null;

}


// ============================================
// GET – API-STATUS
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
// POST – BUCHUNG ERSTELLEN
// ============================================

export async function POST(request: NextRequest) {

  try {

    // ========================================
    // 01: ONLINE-BUCHUNG AKTIV?
    // ========================================

    if (!BOOKING_ENABLED) {

      return errorResponse(

        'Die Online-Buchung steht momentan nicht zur Verfügung.',

        503,

        'BOOKING_DISABLED'

      );

    }


    // ========================================
    // 02: HERKUNFT PRÜFEN
    // ========================================

    const origin = request.headers.get('origin');

    if (!origin || !allowedOrigins.has(origin)) {

      return errorResponse(

        'Diese Anfrage ist nicht erlaubt.',

        403,

        'INVALID_ORIGIN'

      );

    }


    // ========================================
    // 03: CONTENT TYPE PRÜFEN
    // ========================================

    const contentType =

      request.headers.get('content-type') || '';

    if (

      contentType.split(';')[0]
        .trim()
        .toLowerCase() !== 'application/json'

    ) {

      return errorResponse(

        'Ungültiges Anfrageformat.',

        415,

        'INVALID_CONTENT_TYPE'

      );

    }


    // ========================================
    // 04: JSON EINLESEN
    // ========================================

    let rawBody: unknown;

    try {

      rawBody = await readJsonBody(request);

    } catch (error) {

      if (error instanceof BodyTooLargeError) {

        return errorResponse(

          'Die Buchungsanfrage ist zu gross.',

          413,

          'REQUEST_TOO_LARGE'

        );

      }

      return errorResponse(

        'Ungültige Buchungsanfrage.',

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

        400,

        'INVALID_REQUEST'

      );

    }

    const body =
      rawBody as Record<string, unknown>;


    // ========================================
    // 05: SPAM-SCHUTZ
    // ========================================

    if (

      body.website !== undefined &&

      body.website !== ''

    ) {

      return errorResponse(

        'Die Buchungsanfrage konnte nicht verarbeitet werden.',

        400,

        'INVALID_REQUEST'

      );

    }


    // ========================================
    // 06: TESTBUCHUNGEN VERBIETEN
    // ========================================

    if (

      (
        body.test_booking !== undefined &&
        body.test_booking !== false
      )

      ||

      (
        body.is_test_booking !== undefined &&
        body.is_test_booking !== false
      )

      ||

      (
        body.p_test_booking !== undefined &&
        body.p_test_booking !== false
      )

    ) {

      return errorResponse(

        'Testbuchungen sind über die öffentliche Buchungsseite nicht erlaubt.',

        403,

        'TEST_BOOKING_FORBIDDEN'

      );

    }


    // ========================================
    // 07: BUCHUNGSDATEN ÜBERNEHMEN
    // ========================================

    const requestId = body.request_id;

    const sessionId = body.session_id;

    const firstName = cleanText(body.first_name);

    const lastName = cleanText(body.last_name);

    const email =
      cleanText(body.email).toLowerCase();

    const phone = cleanText(body.phone);

    const customerNotes =
      cleanText(body.customer_notes);

    const participants = body.participants;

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


    // ========================================
    // 08: BUCHUNGSDATEN VALIDIEREN
    // ========================================

    if (

      !isUuid(requestId) ||

      !isUuid(sessionId)

    ) {

      return errorResponse(

        'Ungültige Buchungsanfrage.',

        400,

        'INVALID_REQUEST'

      );

    }


    if (

      firstName.length < 1 ||

      firstName.length > 100

    ) {

      return errorResponse(

        'Bitte einen gültigen Vornamen eingeben.'

      );

    }


    if (

      lastName.length < 1 ||

      lastName.length > 100

    ) {

      return errorResponse(

        'Bitte einen gültigen Nachnamen eingeben.'

      );

    }


    if (!isValidEmail(email)) {

      return errorResponse(

        'Bitte eine gültige E-Mail-Adresse eingeben.'

      );

    }


    if (phone.length > 50) {

      return errorResponse(

        'Ungültige Telefonnummer.'

      );

    }


    if (customerNotes.length > 2000) {

      return errorResponse(

        'Die Anmerkung ist zu lang.'

      );

    }


    if (

      typeof participants !== 'number' ||

      !Number.isInteger(participants) ||

      participants < 1 ||

      participants > 10000

    ) {

      return errorResponse(

        'Ungültige Teilnehmerzahl.'

      );

    }


    if (!isValidPrice(expectedUnitPrice)) {

      return errorResponse(

        'Ungültiger Buchungspreis.',

        400,

        'INVALID_PRICE'

      );

    }


    // ========================================
    // 09: AGB UND DATENSCHUTZ PRÜFEN
    // ========================================

    if (!agbAccepted) {

      return errorResponse(

        'Bitte akzeptiere die AGB.',

        400,

        'AGB_REQUIRED'

      );

    }


    if (!privacyAccepted) {

      return errorResponse(

        'Bitte bestätige die Kenntnisnahme der Datenschutzerklärung.',

        400,

        'PRIVACY_REQUIRED'

      );

    }


    if (

      !isValidVersion(agbVersion) ||

      !isValidVersion(privacyVersion)

    ) {

      return errorResponse(

        'Die rechtlichen Dokumentversionen fehlen oder sind ungültig. Bitte lade die Buchungsseite neu.',

        409,

        'LEGAL_VERSION_CHANGED'

      );

    }


    // ========================================
    // 10: RATE LIMIT PRÜFEN
    // ========================================

    if (!checkRateLimit(email)) {

      return errorResponse(

        'Zu viele Buchungsanfragen. Bitte versuche es später erneut.',

        429,

        'RATE_LIMIT_EXCEEDED'

      );

    }


    // ========================================
    // 11: GESCHÜTZTEN SERVER-CLIENT LADEN
    // ========================================

    const supabase = createAdminClient();


    // ========================================
    // 12: BUCHUNG ERSTELLEN
    //
    // Alle 15 Parameter werden übermittelt.
    //
    // Die Datenbank prüft:
    // - Buchungsmodus
    // - AGB-Version
    // - Datenschutzversion
    // - Dokumentarchiv
    // - Preis
    // - Verfügbarkeit
    // - Doppelbuchungen
    //
    // Testbuchungen sind öffentlich verboten.
    // ========================================

    const { data, error } = await supabase.rpc(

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

        p_agb_version: agbVersion,

        p_privacy_notice_version:
          privacyVersion,

        p_join_waitlist: joinWaitlist,

        p_expected_unit_price:
          expectedUnitPrice,

        p_privacy_acknowledged:
          privacyAccepted,

        p_test_booking: false

      }

    );


    // ========================================
    // 13: DATENBANKFEHLER VERARBEITEN
    // ========================================

    if (error) {

      const response =
        handleBookingError(error.message);

      if (response) {

        return response;

      }

      console.error(

        '[RUNA NATURA] Booking RPC failed',

        { code: error.code }

      );

      return errorResponse(

        'Die Buchung konnte momentan nicht verarbeitet werden. Bitte versuche es erneut.',

        500,

        'BOOKING_ERROR'

      );

    }


    // ========================================
    // 14: BUCHUNGSERGEBNIS VALIDIEREN
    // ========================================

    if (

      !data ||

      typeof data !== 'object' ||

      Array.isArray(data)

    ) {

      return errorResponse(

        'Die Buchungsbestätigung konnte nicht überprüft werden.',

        500,

        'INVALID_BOOKING_RESPONSE'

      );

    }


    const result =
      data as Record<string, unknown>;


    if (

      result.success !== true ||

      typeof result.duplicate !== 'boolean' ||

      result.is_test_booking !== false ||

      typeof result.booking_number !== 'number' ||

      !Number.isSafeInteger(result.booking_number) ||

      result.booking_number < 1 ||

      (
        result.status !== 'confirmed' &&
        result.status !== 'waitlisted'
      ) ||

      (
        result.payment_status !== 'unpaid' &&
        result.payment_status !== 'not_required'
      ) ||

      result.participants !== participants ||

      result.unit_price !== expectedUnitPrice ||

      typeof result.total_price !== 'number' ||

      !Number.isFinite(result.total_price) ||

      result.total_price < 0 ||

      Math.round(result.total_price * 100) !==

        Math.round(expectedUnitPrice * 100) *
        participants ||

      result.currency !== 'CHF'

    ) {

      console.error(

        '[RUNA NATURA] Invalid booking response'

      );

      return errorResponse(

        'Die Buchungsbestätigung konnte nicht eindeutig überprüft werden. Bitte wiederhole dieselbe Buchungsanfrage.',

        500,

        'INVALID_BOOKING_RESPONSE'

      );

    }


    // ========================================
    // 15: ERFOLGREICHE BUCHUNG
    // ========================================

    const duplicate =
      result.duplicate === true;

    const waitlisted =
      result.status === 'waitlisted';

    return jsonResponse(

      {

        success: true,

        duplicate,

        booking_number:
          result.booking_number,

        status:
          result.status,

        payment_status:
          result.payment_status,

        participants:
          result.participants,

        unit_price:
          result.unit_price,

        total_price:
          result.total_price,

        currency: 'CHF',

        is_test_booking: false,

        message: waitlisted

          ? 'Du wurdest erfolgreich auf die Warteliste aufgenommen.'

          : 'Deine Buchung wurde erfolgreich erfasst.'

      },

      duplicate ? 200 : 201

    );


  } catch (error) {

    console.error(

      '[RUNA NATURA] Booking API error',

      {

        type: error instanceof Error

          ? error.name

          : 'UnknownError'

      }

    );

    return errorResponse(

      'Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.',

      500,

      'INTERNAL_ERROR'

    );

  }

}
