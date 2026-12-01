'use client';

import Link from 'next/link';

import {
  useRef,
  useState
} from 'react';

import type {
  FormEvent,
  CSSProperties
} from 'react';


// ============================================
// RUNA NATURA
// ÖFFENTLICHES BUCHUNGSFORMULAR
// ============================================

interface BookingFormProps {

  sessionId: string;
  offerTitle: string;
  offerSlug: string;

  dateLabel: string;
  timeLabel: string;

  location?: string | null;

  unitPrice: number;
  maxParticipants: number;
  availablePlaces: number;

  bookingOpen: boolean;
  waitlistEnabled: boolean;

  cancellationText: string;

  apiEnabled: boolean;

  agbVersion: string;
  privacyVersion: string;
  agbVersionUrl?: string;
  privacyVersionUrl?: string;
  agbPublishedDate?: string;
  privacyPublishedDate?: string;
  legalDocumentsComplete?: boolean;

}


// ============================================
// BUCHUNGSERGEBNIS
// ============================================

interface BookingResult {

  success: true;

  duplicate: boolean;

  booking_number: number;

  status: 'confirmed' | 'waitlisted';

  payment_status: 'unpaid' | 'not_required';

  participants: number;

  unit_price: number;
  total_price: number;

  currency: 'CHF';

  is_test_booking: false;

  message?: string;

}


// ============================================
// RUNA NATURA FARBEN
// ============================================

const colors = {

  green: '#293C20',
  olive: '#536B32',
  sage: '#B6C0A1',
  cream: '#F6F4E7',
  light: '#E5E9D8',
  brown: '#98603C',
  gold: '#B88E4C',
  red: '#A13B30'

};


// ============================================
// DESIGN
// ============================================

const panelStyle: CSSProperties = {

  background: 'rgba(255,255,255,0.85)',

  border: `1px solid ${colors.sage}`,

  borderRadius: '24px',

  padding: 'clamp(18px, 4vw, 30px)',

  marginBottom: '24px',

  color: colors.green

};


const inputStyle: CSSProperties = {

  display: 'block',

  width: '100%',

  boxSizing: 'border-box',

  padding: '13px 15px',

  border: `1px solid ${colors.sage}`,

  borderRadius: '12px',

  background: '#FFFFFF',

  color: colors.green,

  fontSize: '16px',

  fontFamily: 'inherit',

  minHeight: '48px',

  marginTop: '8px'

};


const labelStyle: CSSProperties = {

  display: 'block',

  fontSize: '14px',

  fontWeight: 600,

  color: colors.green,

  marginBottom: '18px'

};


const gridStyle: CSSProperties = {

  display: 'grid',

  gridTemplateColumns:
    'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',

  gap: '16px'

};


const checkboxStyle: CSSProperties = {

  display: 'flex',

  alignItems: 'flex-start',

  gap: '12px',

  fontSize: '14px',

  lineHeight: 1.8,

  cursor: 'pointer'

};


const buttonStyle: CSSProperties = {

  display: 'block',

  width: '100%',

  padding: '17px 24px',

  border: 'none',

  borderRadius: '40px',

  background: colors.olive,

  color: '#FFFFFF',

  fontSize: '16px',

  fontWeight: 600,

  fontFamily: 'inherit',

  cursor: 'pointer',

  lineHeight: 1.5

};


const noticeStyle: CSSProperties = {

  background: colors.light,

  border: `1px solid ${colors.sage}`,

  borderRadius: '16px',

  padding: '18px',

  marginBottom: '20px',

  fontSize: '14px',

  lineHeight: 1.8

};


// ============================================
// PREIS FORMATIEREN
// ============================================

function formatMoney(value: number): string {

  return new Intl.NumberFormat('de-CH', {

    style: 'currency',

    currency: 'CHF',

    minimumFractionDigits: 2,

    maximumFractionDigits: 2

  }).format(value);

}


// ============================================
// DOKUMENTVERSION PRÜFEN
// ============================================

function isValidVersion(value: string): boolean {

  return (

    typeof value === 'string' &&

    value.trim().length > 0 &&

    value.length <= 100 &&

    value === value.trim() &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)

  );

}


// ============================================
// PREIS PRÜFEN
// ============================================

function isValidPrice(value: number): boolean {

  return (

    Number.isFinite(value) &&

    value >= 0 &&

    value <= 99999999.99 &&

    Number(value.toFixed(2)) === value

  );

}


// ============================================
// API-ANTWORT PRÜFEN
// ============================================

function isRecord(

  value: unknown

): value is Record<string, unknown> {

  return (

    value !== null &&

    typeof value === 'object' &&

    !Array.isArray(value)

  );

}


// ============================================
// BUCHUNGSERGEBNIS VALIDIEREN
// ============================================

function isValidBookingResult(

  value: unknown,

  expectedParticipants: number,

  expectedUnitPrice: number

): value is BookingResult {

  if (!isRecord(value)) {

    return false;

  }

  return (

    value.success === true &&

    typeof value.duplicate === 'boolean' &&

    typeof value.booking_number === 'number' &&

    Number.isSafeInteger(value.booking_number) &&

    value.booking_number > 0 &&

    (

      value.status === 'confirmed' ||

      value.status === 'waitlisted'

    ) &&

    (

      value.payment_status === 'unpaid' ||

      value.payment_status === 'not_required'

    ) &&

    value.participants === expectedParticipants &&

    value.unit_price === expectedUnitPrice &&

    typeof value.total_price === 'number' &&

    Number.isFinite(value.total_price) &&

    value.total_price >= 0 &&

    Math.round(value.total_price * 100) ===

      Math.round(expectedUnitPrice * 100) *

      expectedParticipants &&

    value.currency === 'CHF' &&

    value.is_test_booking === false

  );

}


// ============================================
// BUCHUNGSFORMULAR
// ============================================

export default function BookingForm(

  props: BookingFormProps

) {

  // ==========================================
  // FORMULARZUSTAND
  // ==========================================

  const [participants, setParticipants] =
    useState(1);

  const [firstName, setFirstName] =
    useState('');

  const [lastName, setLastName] =
    useState('');

  const [email, setEmail] =
    useState('');

  const [phone, setPhone] =
    useState('');

  const [customerNotes, setCustomerNotes] =
    useState('');

  const [website, setWebsite] =
    useState('');


  // ==========================================
  // RECHTLICHE BESTÄTIGUNGEN
  // ==========================================

  const [agbAccepted, setAgbAccepted] =
    useState(false);

  const [privacyAccepted, setPrivacyAccepted] =
    useState(false);

  const [joinWaitlist, setJoinWaitlist] =
    useState(false);


  // ==========================================
  // BUCHUNGSSTATUS
  // ==========================================

  const [busy, setBusy] =
    useState(false);

  const [uncertain, setUncertain] =
    useState(false);

  const [priceChanged, setPriceChanged] =
    useState(false);

  const [legalChanged, setLegalChanged] =
    useState(false);

  const [error, setError] =
    useState('');

  const [result, setResult] =
    useState<BookingResult | null>(null);


  // ==========================================
  // DOPPELBUCHUNGEN VERHINDERN
  // ==========================================

  const submitting = useRef(false);

  const requestId = useRef<string | null>(null);

  const pendingBody = useRef<string | null>(null);


  // ==========================================
  // DOKUMENTVERSIONEN VALIDIEREN
  // ==========================================

  const agbLinkValid = isValidVersion(props.agbVersion) &&
    props.agbVersionUrl === `/rechtliches/agb/${encodeURIComponent(props.agbVersion)}`;
  const privacyLinkValid = isValidVersion(props.privacyVersion) &&
    props.privacyVersionUrl === `/rechtliches/datenschutz/${encodeURIComponent(props.privacyVersion)}`;

  const documentsValid =

    props.legalDocumentsComplete === true &&
    agbLinkValid && privacyLinkValid &&
    Boolean(props.agbPublishedDate && props.privacyPublishedDate);


  const testDocuments =

    props.agbVersion.startsWith('TEST-') ||

    props.privacyVersion.startsWith('TEST-');


  const legalReady =

    documentsValid &&

    !testDocuments;


  // ==========================================
  // TEILNEHMER UND PREIS
  // ==========================================

  const validPrice =
    isValidPrice(props.unitPrice);


  const maxSelectable = Math.max(

    0,

    Math.min(

      10000,

      props.waitlistEnabled

        ? props.maxParticipants

        : Math.min(

            props.maxParticipants,

            props.availablePlaces

          )

    )

  );


  const participantsValid =

    Number.isInteger(participants) &&

    participants >= 1 &&

    participants <= maxSelectable;


  const needsWaitlist =

    participants > props.availablePlaces;


  const totalPrice =

    Math.round(props.unitPrice * 100) *

    participants / 100;


  // ==========================================
  // BUCHUNGSFREIGABE
  // ==========================================

  const bookingEnabled =

    props.apiEnabled &&

    legalReady;


  const canBook =

    bookingEnabled &&

    props.bookingOpen &&

    validPrice &&

    participantsValid &&

    !priceChanged &&

    !legalChanged &&

    (

      !needsWaitlist ||

      (

        props.waitlistEnabled &&

        joinWaitlist

      )

    );


  const formDisabled =

    busy ||

    uncertain ||

    priceChanged ||

    legalChanged ||

    !bookingEnabled ||

    !props.bookingOpen ||

    !validPrice ||

    maxSelectable === 0;


  // ==========================================
  // ANFRAGE ZURÜCKSETZEN
  // ==========================================

  function clearPendingRequest() {

    requestId.current = null;

    pendingBody.current = null;

  }


  // ==========================================
  // UNKLARES BUCHUNGSERGEBNIS
  // ==========================================

  function markUncertain(message: string) {

    setUncertain(true);

    setError(message);

  }


  // ==========================================
  // BUCHUNG ABSENDEN
  // ==========================================

  async function handleSubmit(

    event: FormEvent<HTMLFormElement>

  ) {

    event.preventDefault();


    if (

      submitting.current ||

      !bookingEnabled ||

      priceChanged ||

      legalChanged ||

      result

    ) {

      return;

    }


    if (!uncertain && !canBook) {

      setError(

        'Bitte überprüfe deine Buchungsangaben.'

      );

      return;

    }


    setError('');


    // ========================================
    // NEUE BUCHUNGSANFRAGE VALIDIEREN
    // ========================================

    if (!pendingBody.current) {

      if (

        !firstName.trim() ||

        firstName.trim().length > 100 ||

        !lastName.trim() ||

        lastName.trim().length > 100

      ) {

        setError(

          'Bitte gib deinen Vor- und Nachnamen ein.'

        );

        return;

      }


      const cleanEmail =

        email.trim().toLowerCase();


      if (

        cleanEmail.length > 254 ||

        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/

          .test(cleanEmail)

      ) {

        setError(

          'Bitte gib eine gültige E-Mail-Adresse ein.'

        );

        return;

      }


      if (phone.trim().length > 50) {

        setError(

          'Bitte überprüfe deine Telefonnummer.'

        );

        return;

      }


      if (customerNotes.trim().length > 2000) {

        setError(

          'Deine Nachricht darf maximal 2000 Zeichen enthalten.'

        );

        return;

      }


      if (!participantsValid) {

        setError(

          'Bitte überprüfe die Teilnehmeranzahl.'

        );

        return;

      }


      if (!agbAccepted) {

        setError(

          'Bitte lies und akzeptiere unsere AGB.'

        );

        return;

      }


      if (!privacyAccepted) {

        setError(

          'Bitte bestätige die Kenntnisnahme der Datenschutzerklärung.'

        );

        return;

      }


      if (!legalReady) {

        setError(

          'Die rechtlichen Dokumente sind momentan nicht freigegeben.'

        );

        return;

      }


      if (!validPrice) {

        setError(

          'Der Buchungspreis ist momentan nicht verfügbar.'

        );

        return;

      }


      if (

        needsWaitlist &&

        (!props.waitlistEnabled || !joinWaitlist)

      ) {

        setError(

          'Bitte bestätige die Anmeldung zur Warteliste.'

        );

        return;

      }


      // Eindeutige Anfrage-ID erstellen

      try {

        requestId.current =

          crypto.randomUUID();

      } catch {

        setError(

          'Die Buchung konnte nicht vorbereitet werden. Bitte verwende einen aktuellen Browser.'

        );

        return;

      }


      // ======================================
      // BUCHUNGSDATEN ZUSAMMENSTELLEN
      // ======================================

      pendingBody.current = JSON.stringify({

        request_id: requestId.current,

        session_id: props.sessionId,

        first_name: firstName.trim(),

        last_name: lastName.trim(),

        email: cleanEmail,

        phone: phone.trim(),

        participants,

        expected_unit_price: props.unitPrice,

        customer_notes: customerNotes.trim(),

        agb_accepted: agbAccepted,

        privacy_accepted: privacyAccepted,

        agb_version: props.agbVersion,

        privacy_notice_version:

          props.privacyVersion,

        join_waitlist:

          needsWaitlist && joinWaitlist,

        website

      });

    }


    // ========================================
    // API-ANFRAGE
    // ========================================

    const wasUncertain = uncertain;

    submitting.current = true;

    setBusy(true);


    const controller = new AbortController();

    const timeout = window.setTimeout(

      () => controller.abort(),

      20000

    );


    try {

      const response = await fetch(

        '/api/bookings',

        {

          method: 'POST',

          headers: {

            'Content-Type': 'application/json'

          },

          cache: 'no-store',

          signal: controller.signal,

          body: pendingBody.current

        }

      );


      const data: unknown =

        await response.json().catch(

          () => null

        );


      // ======================================
      // FEHLERBEHANDLUNG
      // ======================================

      if (!response.ok) {

        const code =

          isRecord(data) &&

          typeof data.code === 'string'

            ? data.code

            : 'UNKNOWN_ERROR';


        const message =

          isRecord(data) &&

          typeof data.message === 'string'

            ? data.message

            : 'Die Buchung konnte momentan nicht abgeschlossen werden.';


        // ====================================
        // VORHERIGES ERGEBNIS UNKLAR
        // Anfrage-ID unbedingt behalten
        // ====================================

        if (wasUncertain) {

          markUncertain(

            'Der Status deiner ursprünglichen Buchung konnte noch nicht eindeutig festgestellt werden. Bitte versuche es erneut oder kontaktiere uns, bevor du eine neue Buchung erstellst.'

          );

          return;

        }


        // ====================================
        // PREIS WURDE GEÄNDERT
        // ====================================

        if (

          response.status === 409 &&

          code === 'PRICE_CHANGED'

        ) {

          setPriceChanged(true);

          setAgbAccepted(false);

          setPrivacyAccepted(false);

          setUncertain(false);

          clearPendingRequest();

          setError(

            'Der Veranstaltungspreis wurde aktualisiert. Bitte lade die Seite neu und überprüfe den neuen Preis.'

          );

          return;

        }


        // ====================================
        // AGB ODER DATENSCHUTZ GEÄNDERT
        // ====================================

        if (

          response.status === 409 &&

          code === 'LEGAL_VERSION_CHANGED'

        ) {

          setLegalChanged(true);

          setAgbAccepted(false);

          setPrivacyAccepted(false);

          setUncertain(false);

          clearPendingRequest();

          setError(

            'Unsere AGB oder Datenschutzerklärung wurden aktualisiert. Bitte lade die Seite neu, lies die aktuellen Dokumente und bestätige diese erneut.'

          );

          return;

        }


        // ====================================
        // SERVERFEHLER ODER RATE LIMIT
        // ====================================

        if (

          response.status >= 500 ||

          response.status === 429 ||

          response.status === 408 ||

          code === 'REQUEST_CONFLICT' ||

          !isRecord(data)

        ) {

          markUncertain(

            'Deine Buchung konnte noch nicht eindeutig bestätigt werden. Bitte versuche es erneut. Dabei wird dieselbe Buchungsanfrage verwendet.'

          );

          return;

        }


        // ====================================
        // SONSTIGE ABGELEHNTE ANFRAGEN
        // ====================================

        clearPendingRequest();

        setUncertain(false);

        setError(message);

        return;

      }


      // ======================================
      // ERFOLGREICHE ANTWORT VALIDIEREN
      // ======================================

      if (

        !isValidBookingResult(

          data,

          participants,

          props.unitPrice

        )

      ) {

        markUncertain(

          'Die Buchungsbestätigung konnte nicht eindeutig verarbeitet werden. Bitte versuche es erneut oder kontaktiere uns.'

        );

        return;

      }


      // ======================================
      // BUCHUNG ERFOLGREICH
      // ======================================

      setResult(data);

      setUncertain(false);

      setError('');

      clearPendingRequest();


    } catch {

      markUncertain(

        'Die Verbindung zum Buchungssystem wurde unterbrochen. Deine Buchung könnte bereits gespeichert worden sein. Bitte versuche es erneut, ohne eine neue Buchung zu erstellen.'

      );

    } finally {

      window.clearTimeout(timeout);

      submitting.current = false;

      setBusy(false);

    }

  }


  // ==========================================
  // BUCHUNGSBESTÄTIGUNG
  // ==========================================

  if (result) {

    const bookingNumber =

      `RN-${String(result.booking_number).padStart(6, '0')}`;


    const waitlisted =

      result.status === 'waitlisted';


    return (

      <section

        style={{

          ...panelStyle,

          textAlign: 'center'

        }}

        aria-live="polite"

      >

        <div

          aria-hidden="true"

          style={{

            fontSize: '48px',

            marginBottom: '15px'

          }}

        >

          {waitlisted ? '🌿' : '✓'}

        </div>


        <h2>

          {waitlisted

            ? 'Du stehst auf der Warteliste'

            : 'Vielen Dank für deine Buchung'}

        </h2>


        <p style={{ lineHeight: 1.8 }}>

          {waitlisted

            ? 'Deine Anmeldung zur Warteliste wurde erfolgreich gespeichert. Ein Platz ist noch nicht verbindlich reserviert.'

            : 'Deine Buchung wurde erfolgreich gespeichert.'}

        </p>


        <div

          style={{

            ...noticeStyle,

            marginTop: '25px'

          }}

        >

          <div>Buchungsnummer</div>

          <strong

            style={{

              fontSize: '25px',

              display: 'block',

              margin: '10px 0'

            }}

          >

            {bookingNumber}

          </strong>


          <p>{props.offerTitle}</p>

          <p>{props.dateLabel}</p>

          <p>{props.timeLabel}</p>

          <p>

            Teilnehmer: {result.participants}

          </p>

          <strong>

            Gesamtbetrag: {

              formatMoney(result.total_price)

            }

          </strong>

        </div>


        {!waitlisted &&

          result.payment_status === 'unpaid' && (

          <p style={{ lineHeight: 1.8 }}>

            Deine Buchung ist gespeichert.

            Es wurde noch keine Zahlung ausgelöst.

          </p>

        )}


        {result.payment_status === 'not_required' && (

          <p>

            Für diese Anmeldung ist keine Zahlung erforderlich.

          </p>

        )}


        <div style={{ ...noticeStyle, textAlign: 'left' }}>
          <strong>Bestätigte Dokumentversionen</strong>
          <p>{agbLinkValid && <Link href={props.agbVersionUrl!} target="_blank" rel="noopener noreferrer">AGB – {props.agbVersion} ↗</Link>}</p>
          <p>{privacyLinkValid && <Link href={props.privacyVersionUrl!} target="_blank" rel="noopener noreferrer">Datenschutzerklärung – {props.privacyVersion} ↗</Link>}</p>
        </div>

        <p

          style={{

            fontSize: '13px',

            lineHeight: 1.8

          }}

        >

          Bitte bewahre deine Buchungsnummer auf.

        </p>


        <div

          style={{

            display: 'flex',

            flexWrap: 'wrap',

            justifyContent: 'center',

            gap: '20px',

            marginTop: '30px'

          }}

        >

          <Link href="/angebote">

            Weitere Angebote entdecken

          </Link>

          <Link href="/kontakt">

            Kontakt aufnehmen

          </Link>

        </div>

      </section>

    );

  }


  // ==========================================
  // BUTTON-BESCHRIFTUNG
  // ==========================================

  let submitLabel =

    'Jetzt verbindlich buchen';


  if (!bookingEnabled) {

    submitLabel = 'Online-Buchung folgt';

  } else if (legalChanged || priceChanged) {

    submitLabel = 'Bitte Seite neu laden';

  } else if (busy) {

    submitLabel = 'Buchung wird verarbeitet …';

  } else if (uncertain) {

    submitLabel = 'Buchungsanfrage erneut senden';

  } else if (!props.bookingOpen) {

    submitLabel = 'Buchung geschlossen';

  } else if (maxSelectable === 0) {

    submitLabel = 'Ausgebucht';

  } else if (needsWaitlist) {

    submitLabel = 'Auf die Warteliste';

  } else if (props.unitPrice === 0) {

    submitLabel = 'Jetzt kostenlos anmelden';

  }


  const submitDisabled =

    busy ||

    !bookingEnabled ||

    priceChanged ||

    legalChanged ||

    (

      !uncertain &&

      (

        !canBook ||

        !agbAccepted ||

        !privacyAccepted

      )

    );


  // ==========================================
  // FORMULAR ANZEIGEN
  // ==========================================

  return (

    <form

      onSubmit={handleSubmit}

      aria-busy={busy}

    >


      {/* ====================================
          ANGEBOTSINFORMATIONEN
          ==================================== */}

      <section style={panelStyle}>

        <h2 style={{ marginTop: 0 }}>

          {props.offerTitle}

        </h2>


        <div style={gridStyle}>

          <div>

            <strong>Datum</strong>

            <p>{props.dateLabel}</p>

          </div>


          <div>

            <strong>Uhrzeit</strong>

            <p>{props.timeLabel}</p>

          </div>


          {props.location && (

            <div>

              <strong>Veranstaltungsort</strong>

              <p>{props.location}</p>

            </div>

          )}


          <div>

            <strong>Preis pro Person</strong>

            <p>

              {!validPrice

                ? 'Nicht verfügbar'

                : props.unitPrice === 0

                  ? 'Kostenlos'

                  : formatMoney(props.unitPrice)}

            </p>

          </div>

        </div>


        <div style={noticeStyle}>

          {props.availablePlaces > 0 ? (

            <strong>

              {props.availablePlaces === 1

                ? 'Noch 1 freier Platz'

                : `Noch ${props.availablePlaces} freie Plätze`}

            </strong>

          ) : (

            <strong>

              {props.waitlistEnabled

                ? 'Ausgebucht – Warteliste verfügbar'

                : 'Dieser Termin ist ausgebucht'}

            </strong>

          )}

        </div>

      </section>


      {/* ====================================
          BUCHUNGSSPERRE
          ==================================== */}

      {!bookingEnabled && (

        <div

          role="status"

          style={noticeStyle}

        >

          <strong>Online-Buchung folgt</strong>

          <p style={{ marginBottom: 0 }}>

            Die Online-Buchung steht momentan

            noch nicht zur Verfügung.

            Bei Fragen kannst du uns gerne

            kontaktieren.

          </p>

        </div>

      )}


      {bookingEnabled && !props.bookingOpen && (

        <div style={noticeStyle}>

          Die Buchung für diesen Termin ist geschlossen.

        </div>

      )}


      {/* ====================================
          FORMULARFELDER
          ==================================== */}

      <fieldset

        disabled={formDisabled}

        style={{

          border: 'none',

          padding: 0,

          margin: 0,

          minWidth: 0

        }}

      >


        {/* ==================================
            TEILNEHMER
            ================================== */}

        <section style={panelStyle}>

          <h2 style={{ marginTop: 0 }}>

            Deine Teilnahme

          </h2>


          <label style={labelStyle}>

            Anzahl Teilnehmer

            <input

              type="number"

              min={1}

              max={Math.max(1, maxSelectable)}

              step={1}

              required

              value={

                Number.isNaN(participants)

                  ? ''

                  : participants

              }

              onChange={event => {

                setParticipants(

                  event.target.valueAsNumber

                );

                setJoinWaitlist(false);

                setError('');

              }}

              style={{

                ...inputStyle,

                maxWidth: '180px'

              }}

            />

          </label>


          {needsWaitlist && props.waitlistEnabled && (

            <div

              style={{

                ...noticeStyle,

                color: colors.brown

              }}

            >

              <p style={{ marginTop: 0 }}>

                Für die gewünschte Teilnehmeranzahl

                stehen momentan nicht genügend

                freie Plätze zur Verfügung.

              </p>


              <label style={checkboxStyle}>

                <input

                  type="checkbox"

                  checked={joinWaitlist}

                  required

                  onChange={event =>

                    setJoinWaitlist(

                      event.target.checked

                    )

                  }

                  style={{

                    accentColor: colors.olive,

                    marginTop: '5px'

                  }}

                />

                <span>

                  Ich möchte meine Gruppe

                  auf die Warteliste setzen lassen.

                  Falls ausreichend Plätze verfügbar

                  werden, kann die Anmeldung direkt

                  bestätigt werden.

                </span>

              </label>

            </div>

          )}

        </section>


        {/* ==================================
            KONTAKTDATEN
            ================================== */}

        <section style={panelStyle}>

          <h2 style={{ marginTop: 0 }}>

            Deine Kontaktdaten

          </h2>


          <div style={gridStyle}>

            <label style={labelStyle}>

              Vorname *

              <input

                type="text"

                name="first_name"

                autoComplete="given-name"

                maxLength={100}

                required

                value={firstName}

                onChange={event =>

                  setFirstName(event.target.value)

                }

                style={inputStyle}

              />

            </label>


            <label style={labelStyle}>

              Nachname *

              <input

                type="text"

                name="last_name"

                autoComplete="family-name"

                maxLength={100}

                required

                value={lastName}

                onChange={event =>

                  setLastName(event.target.value)

                }

                style={inputStyle}

              />

            </label>

          </div>


          <label style={labelStyle}>

            E-Mail-Adresse *

            <input

              type="email"

              name="email"

              autoComplete="email"

              maxLength={254}

              required

              value={email}

              onChange={event =>

                setEmail(event.target.value)

              }

              style={inputStyle}

            />

          </label>


          <label style={labelStyle}>

            Telefonnummer (optional)

            <input

              type="tel"

              name="phone"

              autoComplete="tel"

              maxLength={50}

              value={phone}

              onChange={event =>

                setPhone(event.target.value)

              }

              style={inputStyle}

            />

          </label>


          <label style={labelStyle}>

            Möchtest du uns noch etwas mitteilen?

            <textarea

              name="customer_notes"

              rows={4}

              maxLength={2000}

              value={customerNotes}

              onChange={event =>

                setCustomerNotes(event.target.value)

              }

              style={{

                ...inputStyle,

                resize: 'vertical'

              }}

            />

          </label>


          <p

            style={{

              fontSize: '12px',

              textAlign: 'right',

              color: colors.olive

            }}

          >

            {customerNotes.length} / 2000 Zeichen

          </p>


          <p style={{ fontSize: '12px' }}>

            * Pflichtfelder

          </p>


          {/* Spam-Schutz */}

          <div

            aria-hidden="true"

            style={{

              position: 'absolute',

              left: '-10000px',

              width: '1px',

              height: '1px',

              overflow: 'hidden'

            }}

          >

            <label>

              Website

              <input

                type="text"

                name="website"

                tabIndex={-1}

                autoComplete="off"

                value={website}

                onChange={event =>

                  setWebsite(event.target.value)

                }

              />

            </label>

          </div>

        </section>


        {/* ==================================
            BUCHUNGSÜBERSICHT
            ================================== */}

        <section style={panelStyle}>

          <h2 style={{ marginTop: 0 }}>

            Deine Buchungsübersicht

          </h2>


          <div

            style={{

              display: 'flex',

              justifyContent: 'space-between',

              flexWrap: 'wrap',

              gap: '12px',

              padding: '12px 0'

            }}

          >

            <span>Preis pro Person</span>

            <strong>

              {validPrice

                ? formatMoney(props.unitPrice)

                : 'Nicht verfügbar'}

            </strong>

          </div>


          <div

            style={{

              display: 'flex',

              justifyContent: 'space-between',

              gap: '12px',

              padding: '12px 0'

            }}

          >

            <span>Teilnehmer</span>

            <strong>

              {participantsValid

                ? participants

                : '–'}

            </strong>

          </div>


          <div

            style={{

              display: 'flex',

              justifyContent: 'space-between',

              flexWrap: 'wrap',

              gap: '12px',

              borderTop:

                `1px solid ${colors.sage}`,

              paddingTop: '20px',

              marginTop: '12px',

              fontSize: '20px'

            }}

          >

            <strong>Gesamtbetrag</strong>

            <strong>

              {validPrice && participantsValid

                ? formatMoney(totalPrice)

                : '–'}

            </strong>

          </div>


          {needsWaitlist && (

            <p

              style={{

                fontSize: '13px',

                color: colors.brown,

                lineHeight: 1.8

              }}

            >

              Bei einer Anmeldung zur Warteliste

              wird noch keine Zahlung ausgelöst.

            </p>

          )}

        </section>


        {/* ==================================
            STORNIERUNGSBEDINGUNGEN
            ================================== */}

        <section style={panelStyle}>

          <h2 style={{ marginTop: 0 }}>

            Stornierungsbedingungen

          </h2>


          <p

            style={{

              lineHeight: 1.9,

              whiteSpace: 'pre-wrap'

            }}

          >

            {props.cancellationText}

          </p>

        </section>


      </fieldset>

        {/* ==================================
            RECHTLICHE DOKUMENTE
            ================================== */}

        <section style={panelStyle}>

          <h2 style={{ marginTop: 0 }}>

            Rechtliche Informationen

          </h2>


          <p

            style={{

              fontSize: '14px',

              lineHeight: 1.8

            }}

          >

            Bitte lies vor deiner Buchung unsere

            Allgemeinen Geschäftsbedingungen und

            unsere Datenschutzerklärung.

          </p>


          {!documentsValid && (

            <div

              role="alert"

              style={{

                ...noticeStyle,

                color: colors.red

              }}

            >

              Die rechtlichen Dokumente sind

              momentan nicht vollständig verfügbar.

              Eine Buchung ist deshalb nicht möglich.

            </div>

          )}


          {testDocuments && (

            <div

              style={{

                ...noticeStyle,

                color: colors.brown

              }}

            >

              Die angezeigten Dokumente sind

              Testversionen und noch nicht für

              verbindliche Buchungen freigegeben.

            </div>

          )}


          {/* ==================================
              AGB
              ================================== */}

          <div

            style={{

              border: `1px solid ${colors.sage}`,

              borderRadius: '16px',

              padding: '18px',

              marginTop: '20px'

            }}

          >

            <strong>

              Allgemeine Geschäftsbedingungen

            </strong>


            <p

              style={{

                fontSize: '12px',

                color: colors.olive,

                overflowWrap: 'anywhere'

              }}

            >

              Version: {

                props.agbVersion ||

                'Nicht verfügbar'

              }

            </p>


            <p style={{ fontSize: '12px', color: colors.olive }}>
              Veröffentlicht am: {props.agbPublishedDate || 'Nicht verfügbar'}
            </p>

            {agbLinkValid ? (
            <Link

              href={props.agbVersionUrl!}

              target="_blank"

              rel="noopener noreferrer"

              style={{

                color: colors.olive,

                fontSize: '14px',

                display: 'inline-block',

                marginBottom: '18px'

              }}

            >

              AGB vollständig lesen ↗

            </Link>
            ) : (
              <p>Archivierte Dokumentversion momentan nicht verfügbar.</p>
            )}


            <label style={checkboxStyle}>

              <input

                type="checkbox"

                name="agb_accepted"

                required

                checked={agbAccepted}

                disabled={formDisabled || !legalReady}

                onChange={event =>

                  setAgbAccepted(

                    event.target.checked

                  )

                }

                style={{

                  accentColor: colors.olive,

                  marginTop: '5px',

                  flexShrink: 0

                }}

              />


              <span>

                Ich habe die Allgemeinen

                Geschäftsbedingungen gelesen

                und akzeptiere diese. *

              </span>

            </label>

          </div>


          {/* ==================================
              DATENSCHUTZERKLÄRUNG
              ================================== */}

          <div

            style={{

              border: `1px solid ${colors.sage}`,

              borderRadius: '16px',

              padding: '18px',

              marginTop: '16px'

            }}

          >

            <strong>

              Datenschutzerklärung

            </strong>


            <p

              style={{

                fontSize: '12px',

                color: colors.olive,

                overflowWrap: 'anywhere'

              }}

            >

              Version: {

                props.privacyVersion ||

                'Nicht verfügbar'

              }

            </p>


            <p style={{ fontSize: '12px', color: colors.olive }}>
              Veröffentlicht am: {props.privacyPublishedDate || 'Nicht verfügbar'}
            </p>

            {privacyLinkValid ? (
            <Link

              href={props.privacyVersionUrl!}

              target="_blank"

              rel="noopener noreferrer"

              style={{

                color: colors.olive,

                fontSize: '14px',

                display: 'inline-block',

                marginBottom: '18px'

              }}

            >

              Datenschutzerklärung vollständig lesen ↗

            </Link>
            ) : (
              <p>Archivierte Dokumentversion momentan nicht verfügbar.</p>
            )}


            <label style={checkboxStyle}>

              <input

                type="checkbox"

                name="privacy_accepted"

                required

                checked={privacyAccepted}

                disabled={formDisabled || !legalReady}

                onChange={event =>

                  setPrivacyAccepted(

                    event.target.checked

                  )

                }

                style={{

                  accentColor: colors.olive,

                  marginTop: '5px',

                  flexShrink: 0

                }}

              />


              <span>

                Ich habe die Datenschutzerklärung

                zur Kenntnis genommen. *

              </span>

            </label>

          </div>


          <p

            style={{

              fontSize: '12px',

              color: colors.olive,

              lineHeight: 1.8,

              marginTop: '20px'

            }}

          >

            Die bestätigten Dokumentversionen

            werden zusammen mit deiner Buchung

            gespeichert.

          </p>

        </section>




      {/* ====================================
          FEHLERMELDUNGEN
          ==================================== */}

      {error && (

        <div

          role="alert"

          style={{

            ...panelStyle,

            border: `1px solid ${colors.red}`,

            color: colors.red,

            lineHeight: 1.8

          }}

        >

          <strong>

            Hinweis zu deiner Buchung

          </strong>

          <p style={{ marginBottom: 0 }}>

            {error}

          </p>

        </div>

      )}


      {/* ====================================
          PREIS ODER DOKUMENTE GEÄNDERT
          ==================================== */}

      {(priceChanged || legalChanged) && (

        <section style={panelStyle}>

          <h3 style={{ marginTop: 0 }}>

            Buchungsinformationen aktualisieren

          </h3>


          <p style={{ lineHeight: 1.8 }}>

            Bitte lade die Seite neu.

            Deine bisherigen Bestätigungen

            wurden zurückgesetzt.

            Deine Eingaben müssen anschliessend

            erneut vorgenommen werden.

          </p>


          <button

            type="button"

            onClick={() =>

              window.location.reload()

            }

            style={buttonStyle}

          >

            Seite aktualisieren

          </button>

        </section>

      )}


      {/* ====================================
          UNKLARER BUCHUNGSSTATUS
          ==================================== */}

      {uncertain && (

        <section

          style={{

            ...panelStyle,

            color: colors.brown

          }}

        >

          <h3 style={{ marginTop: 0 }}>

            Buchungsstatus noch nicht eindeutig

          </h3>


          <p style={{ lineHeight: 1.8 }}>

            Bitte lade die Seite nicht neu und

            erstelle keine weitere Buchung.

            Verwende stattdessen die Schaltfläche

            zum erneuten Senden derselben Anfrage.

          </p>


          <p style={{ lineHeight: 1.8 }}>

            Sollte das Problem bestehen bleiben,

            kontaktiere uns bitte, damit wir

            deine Buchung überprüfen können.

          </p>


          {requestId.current && (

            <p

              style={{

                fontSize: '12px',

                overflowWrap: 'anywhere'

              }}

            >

              Anfrage-ID: {requestId.current}

            </p>

          )}


          <Link

            href="/kontakt"

            target="_blank"

            rel="noopener noreferrer"

          >

            Kontakt aufnehmen

          </Link>

        </section>

      )}


      {/* ====================================
          BUCHUNGSBUTTON
          ==================================== */}

      <button

        type="submit"

        disabled={submitDisabled}

        style={{

          ...buttonStyle,

          background: submitDisabled

            ? colors.sage

            : colors.olive,

          cursor: submitDisabled

            ? 'not-allowed'

            : 'pointer',

          opacity: submitDisabled

            ? 0.8

            : 1

        }}

      >

        {submitLabel}

      </button>


      <p

        style={{

          textAlign: 'center',

          fontSize: '12px',

          lineHeight: 1.8,

          color: colors.olive,

          marginTop: '18px'

        }}

      >

        Deine Angaben werden zur Bearbeitung

        deiner Buchungsanfrage verwendet.

      </p>


      <div

        style={{

          textAlign: 'center',

          marginTop: '25px'

        }}

      >

        <Link

          href={`/angebote/${props.offerSlug}`}

          style={{

            color: colors.olive,

            fontSize: '14px'

          }}

        >

          ← Zurück zum Angebot

        </Link>

      </div>

    </form>

  );

}
