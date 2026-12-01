
'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { FormEvent, CSSProperties } from 'react';

// ============================================
// RUNA NATURA
// ÖFFENTLICHES BUCHUNGSFORMULAR
// ============================================

type BookingFormProps = {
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
};

type BookingResult = {
  success: boolean;
  duplicate?: boolean;
  booking_number?: number;
  status?: string;
  payment_status?: string;
  participants?: number;
  total_price?: number;
  currency?: string;
  message?: string;
};

const green = '#293C20';
const olive = '#536B32';
const sage = '#B6C0A1';
const cream = '#F6F4E7';
const light = '#E5E9D8';
const brown = '#98603C';
const red = '#A13B30';

const panel: CSSProperties = {
  background: 'rgba(255,255,255,0.85)',
  border: `1px solid ${sage}`,
  borderRadius: '24px',
  padding: 'clamp(18px, 4vw, 28px)',
  marginBottom: '22px',
  color: green
};

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '13px 15px',
  border: `1px solid ${sage}`,
  borderRadius: '12px',
  background: '#FFFFFF',
  color: green,
  fontSize: '16px',
  fontFamily: 'inherit'
};

const label: CSSProperties = {
  display: 'block',
  marginBottom: '8px',
  fontWeight: 600,
  color: green
};

const button: CSSProperties = {
  display: 'block',
  width: '100%',
  padding: '15px 22px',
  border: 'none',
  borderRadius: '30px',
  background: olive,
  color: '#FFFFFF',
  fontFamily: 'inherit',
  fontSize: '16px',
  fontWeight: 600,
  cursor: 'pointer',
  textAlign: 'center',
  textDecoration: 'none',
  boxSizing: 'border-box'
};

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
  gap: '18px'
};

function formatPrice(value: number) {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2
  }).format(value);
}

// ============================================
// BUCHUNGSFORMULAR
// ============================================

export default function BookingForm({
  sessionId,
  offerTitle,
  offerSlug,
  dateLabel,
  timeLabel,
  location,
  unitPrice,
  maxParticipants,
  availablePlaces,
  bookingOpen,
  waitlistEnabled,
  cancellationText,
  apiEnabled,
  agbVersion,
  privacyVersion
}: BookingFormProps) {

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

  const [agbAccepted, setAgbAccepted] =
    useState(false);

  const [privacyAccepted, setPrivacyAccepted] =
    useState(false);

  const [joinWaitlist, setJoinWaitlist] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  const [result, setResult] =
    useState<BookingResult | null>(null);

  const [uncertain, setUncertain] =
    useState(false);

  const requestId = useRef<string | null>(null);

  const pendingBody = useRef<string | null>(null);

  const submitting = useRef(false);

  const needsWaitlist =
    participants > availablePlaces;

  const totalPrice =
    unitPrice * participants;

  const maxSelectable = Math.max(
    0,
    waitlistEnabled
      ? maxParticipants
      : Math.min(
          maxParticipants,
          availablePlaces
        )
  );

  const canBook =
    apiEnabled &&
    bookingOpen &&
    maxSelectable > 0 &&
    participants <= maxSelectable &&
    (!needsWaitlist ||
      (waitlistEnabled && joinWaitlist));

  const backHref =
    `/angebote/${encodeURIComponent(offerSlug)}`;

  // ==========================================
  // BUCHUNG ABSENDEN
  // ==========================================

  async function submitBooking(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submitting.current || result) {
      return;
    }

    setError('');

    if (!canBook && !uncertain) {
      setError(
        'Dieser Termin ist momentan nicht buchbar.'
      );
      return;
    }

    if (!uncertain) {

      if (!firstName.trim() || !lastName.trim()) {
        setError(
          'Bitte gib deinen Vor- und Nachnamen ein.'
        );
        return;
      }

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
          email.trim()
        )
      ) {
        setError(
          'Bitte gib eine gültige E-Mail-Adresse ein.'
        );
        return;
      }

      if (!agbAccepted || !privacyAccepted) {
        setError(
          'Bitte bestätige die AGB und die Kenntnisnahme der Datenschutzerklärung.'
        );
        return;
      }

      if (
        needsWaitlist &&
        !joinWaitlist
      ) {
        setError(
          'Bitte bestätige deine Anmeldung zur Warteliste.'
        );
        return;
      }
    }

    submitting.current = true;
    setBusy(true);

    try {

      if (!requestId.current) {
        requestId.current =
          crypto.randomUUID();
      }

      // Bei unklarer Serverantwort dieselbe
      // Anfrage mit derselben ID wiederholen.

      if (!pendingBody.current) {
        pendingBody.current = JSON.stringify({
          request_id: requestId.current,
          session_id: sessionId,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          participants,
          customer_notes: customerNotes.trim(),
          agb_accepted: agbAccepted,
          privacy_accepted: privacyAccepted,
          agb_version: agbVersion,
          privacy_notice_version: privacyVersion,
          join_waitlist: needsWaitlist && joinWaitlist,
          website
        });
      }

      const response = await fetch(
        '/api/bookings',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: pendingBody.current,
          cache: 'no-store'
        }
      );

      const data: BookingResult =
        await response.json();

      if (!response.ok || !data.success) {

        // Bei unklarem Ausgang Anfrage-ID
        // und ursprüngliche Daten behalten.

        if (
          response.status >= 500 ||
          response.status === 429 ||
          uncertain
        ) {
          setUncertain(true);

          setError(
            data.message ||
            'Der Buchungsstatus ist noch unklar. Bitte versuche dieselbe Anfrage erneut.'
          );

          return;
        }

        pendingBody.current = null;
        requestId.current = null;

        setError(
          data.message ||
          'Deine Buchung konnte nicht verarbeitet werden.'
        );

        return;
      }

      setResult(data);
      setUncertain(false);

    } catch {

      setUncertain(true);

      setError(
        'Die Verbindung wurde unterbrochen. Möglicherweise wurde deine Buchung bereits gespeichert. Bitte wiederhole dieselbe Anfrage.'
      );

    } finally {

      submitting.current = false;
      setBusy(false);

    }
  }

  // ==========================================
  // ERFOLGREICHE BUCHUNG
  // ==========================================

  if (result?.success) {

    const isWaitlisted =
      result.status === 'waitlisted';

    const isConfirmed =
      result.status === 'confirmed';

    return (
      <div
        style={{
          maxWidth: '760px',
          margin: '35px auto',
          padding: '0 15px'
        }}
      >

        <section
          style={{
            ...panel,
            textAlign: 'center'
          }}
          aria-live="polite"
        >

          <div
            style={{
              fontSize: '52px',
              marginBottom: '15px'
            }}
          >
            {isWaitlisted
              ? '🌿'
              : isConfirmed
                ? '💚'
                : '📋'}
          </div>

          <h1 style={{ color: green }}>
            {isWaitlisted
              ? 'Du stehst auf der Warteliste!'
              : isConfirmed
                ? 'Deine Buchung ist bestätigt!'
                : 'Dein Buchungsstatus'}
          </h1>

          <p style={{ lineHeight: 1.8 }}>
            {isWaitlisted
              ? `Vielen Dank, ${firstName}. Deine Wartelistenanmeldung wurde gespeichert.`
              : isConfirmed
                ? `Vielen Dank, ${firstName}. Wir freuen uns auf dich!`
                : result.message}
          </p>

          <div
            style={{
              background: light,
              padding: '22px',
              borderRadius: '18px',
              margin: '25px 0'
            }}
          >

            <p>Buchungsnummer</p>

            <strong
              style={{
                fontSize: '28px',
                color: olive
              }}
            >
              RN-{String(
                result.booking_number ?? ''
              ).padStart(6, '0')}
            </strong>

          </div>

          <h2>{offerTitle}</h2>

          <p>{dateLabel}</p>

          <p>{timeLabel}</p>

          {location && <p>{location}</p>}

          <p>
            Teilnehmer:{' '}
            {result.participants ?? participants}
          </p>

          <p>
            <strong>
              {isWaitlisted
                ? 'Voraussichtlicher Preis: '
                : 'Gesamtbetrag: '}

              {formatPrice(
                Number(
                  result.total_price ?? totalPrice
                )
              )}
            </strong>
          </p>

          {isWaitlisted ? (

            <p
              style={{
                color: brown,
                lineHeight: 1.7
              }}
            >
              Deine Anmeldung zur Warteliste
              garantiert noch keinen Platz.
              Es ist noch keine Zahlung erforderlich.
            </p>

          ) : isConfirmed &&
            result.payment_status === 'unpaid' ? (

            <p
              style={{
                color: brown,
                lineHeight: 1.7
              }}
            >
              Deine Buchung wurde bestätigt.
              Die Zahlung ist noch ausstehend.
            </p>

          ) : isConfirmed &&
            result.payment_status === 'not_required' ? (

            <p style={{ color: olive }}>
              Für diese Veranstaltung ist keine
              Zahlung erforderlich.
            </p>

          ) : null}

          <p
            style={{
              fontSize: '14px',
              lineHeight: 1.7
            }}
          >
            Bitte bewahre deine Buchungsnummer auf.
            Bei Fragen kannst du uns gerne kontaktieren.
          </p>

          <Link
            href="/angebote"
            style={button}
          >
            Weitere Angebote entdecken →
          </Link>

          <Link
            href="/kontakt"
            style={{
              display: 'inline-block',
              marginTop: '20px',
              color: olive
            }}
          >
            Kontakt aufnehmen
          </Link>

        </section>

      </div>
    );
  }

  // ==========================================
  // FORMULAR DARSTELLEN
  // ==========================================

  return (
    <div
      style={{
        maxWidth: '800px',
        margin: '35px auto 70px',
        padding: '0 15px',
        color: green
      }}
    >

      <Link
        href={backHref}
        style={{
          color: olive,
          display: 'inline-block',
          marginBottom: '22px',
          textDecoration: 'none'
        }}
      >
        ← Zurück zum Angebot
      </Link>

      <header
        style={{
          textAlign: 'center',
          marginBottom: '30px'
        }}
      >

        <h1>Deine Buchung</h1>

        <p style={{ lineHeight: 1.7 }}>
          Sichere dir deinen Platz bei RUNA NATURA.
        </p>

      </header>

      {/* VERANSTALTUNG */}

      <section style={panel}>

        <h2 style={{ marginTop: 0 }}>
          🌿 {offerTitle}
        </h2>

        <p>📅 {dateLabel}</p>

        <p>🕒 {timeLabel}</p>

        {location && (
          <p>📍 {location}</p>
        )}

        <p>
          Preis pro Person:{' '}
          <strong>
            {unitPrice === 0
              ? 'Kostenlos'
              : formatPrice(unitPrice)}
          </strong>
        </p>

        <div
          style={{
            background: light,
            padding: '14px 18px',
            borderRadius: '14px',
            color:
              availablePlaces === 0
                ? brown
                : olive
          }}
        >

          <strong>
            {availablePlaces === 0
              ? 'Ausgebucht'
              : availablePlaces === 1
                ? 'Nur noch 1 Platz verfügbar'
                : `${availablePlaces} freie Plätze`}
          </strong>

          {availablePlaces === 0 &&
            waitlistEnabled &&
            bookingOpen && (
              <p style={{ marginBottom: 0 }}>
                Eine Anmeldung zur Warteliste
                ist möglich.
              </p>
            )}

        </div>

      </section>

      {/* BUCHUNGSSTATUS */}

      {!apiEnabled && (

        <div
          style={{
            ...panel,
            background: cream,
            color: brown
          }}
        >
          Die Online-Buchung wird momentan
          vorbereitet und ist noch nicht freigeschaltet.
        </div>

      )}

      {!bookingOpen && (

        <div
          style={{
            ...panel,
            background: cream,
            color: brown
          }}
        >
          Für diesen Termin ist momentan
          keine Online-Buchung möglich.
        </div>

      )}

      {availablePlaces === 0 &&
        !waitlistEnabled && (

          <div
            style={{
              ...panel,
              color: brown
            }}
          >
            Diese Veranstaltung ist ausgebucht.
            Eine Warteliste ist nicht verfügbar.
          </div>

        )}

      <form
        onSubmit={submitBooking}
        aria-busy={busy}
      >

        <fieldset
          disabled={
            busy ||
            uncertain ||
            !apiEnabled ||
            !bookingOpen ||
            maxSelectable === 0
          }
          style={{
            border: 0,
            padding: 0,
            margin: 0,
            minWidth: 0
          }}
        >

          {/* TEILNEHMER */}

          <section style={panel}>

            <h2 style={{ marginTop: 0 }}>
              Teilnehmer
            </h2>

            <label
              htmlFor="booking-participants"
              style={label}
            >
              Anzahl Personen *
            </label>

            <input
              id="booking-participants"
              type="number"
              min={1}
              max={Math.max(1, maxSelectable)}
              step={1}
              value={participants}
              required
              style={field}
              onChange={(event) => {
                setParticipants(
                  event.target.valueAsNumber || 1
                );
                setJoinWaitlist(false);
              }}
            />

            <p
              style={{
                fontSize: '13px',
                lineHeight: 1.7
              }}
            >
              Maximal {maxSelectable} Personen
              pro Anfrage.
            </p>

            {needsWaitlist &&
              waitlistEnabled && (

                <div
                  style={{
                    background: cream,
                    padding: '18px',
                    borderRadius: '15px',
                    color: brown,
                    marginTop: '18px'
                  }}
                >

                  <p style={{ lineHeight: 1.7 }}>
                    Für deine gewünschte Teilnehmerzahl
                    sind nicht genügend Plätze frei.
                    Du kannst die gesamte Gruppe
                    auf die Warteliste setzen lassen.
                  </p>

                  <label
                    style={{
                      display: 'flex',
                      gap: '12px',
                      alignItems: 'flex-start',
                      cursor: 'pointer'
                    }}
                  >

                    <input
                      type="checkbox"
                      checked={joinWaitlist}
                      required
                      onChange={(event) =>
                        setJoinWaitlist(
                          event.target.checked
                        )
                      }
                      style={{
                        accentColor: olive,
                        width: '19px',
                        height: '19px',
                        flexShrink: 0
                      }}
                    />

                    <span>
                      Ich möchte mich mit allen
                      Teilnehmern auf die Warteliste
                      setzen lassen.
                    </span>

                  </label>

                </div>

              )}

          </section>

          {/* KONTAKTDATEN */}

          <section style={panel}>

            <h2 style={{ marginTop: 0 }}>
              Deine Kontaktdaten
            </h2>

            <div style={grid}>

              <div>

                <label
                  htmlFor="booking-first-name"
                  style={label}
                >
                  Vorname *
                </label>

                <input
                  id="booking-first-name"
                  value={firstName}
                  onChange={(event) =>
                    setFirstName(event.target.value)
                  }
                  autoComplete="given-name"
                  maxLength={100}
                  required
                  style={field}
                />

              </div>

              <div>

                <label
                  htmlFor="booking-last-name"
                  style={label}
                >
                  Nachname *
                </label>

                <input
                  id="booking-last-name"
                  value={lastName}
                  onChange={(event) =>
                    setLastName(event.target.value)
                  }
                  autoComplete="family-name"
                  maxLength={100}
                  required
                  style={field}
                />

              </div>

              <div>

                <label
                  htmlFor="booking-email"
                  style={label}
                >
                  E-Mail-Adresse *
                </label>

                <input
                  id="booking-email"
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  autoComplete="email"
                  maxLength={254}
                  required
                  style={field}
                />

              </div>

              <div>

                <label
                  htmlFor="booking-phone"
                  style={label}
                >
                  Telefonnummer
                </label>

                <input
                  id="booking-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value)
                  }
                  autoComplete="tel"
                  maxLength={50}
                  style={field}
                />

              </div>

            </div>

            <div style={{ marginTop: '22px' }}>

              <label
                htmlFor="booking-notes"
                style={label}
              >
                Deine Mitteilung
              </label>

              <textarea
                id="booking-notes"
                value={customerNotes}
                onChange={(event) =>
                  setCustomerNotes(
                    event.target.value
                  )
                }
                placeholder="Möchtest du uns noch etwas mitteilen?"
                maxLength={2000}
                rows={4}
                style={{
                  ...field,
                  resize: 'vertical'
                }}
              />

              <p
                style={{
                  fontSize: '12px',
                  textAlign: 'right'
                }}
              >
                {customerNotes.length}/2000
              </p>

              <p
                style={{
                  fontSize: '13px',
                  lineHeight: 1.7
                }}
              >
                Bitte gib hier keine vertraulichen
                Gesundheitsdaten ein.
              </p>

            </div>

            <p style={{ fontSize: '13px' }}>
              * Pflichtfelder
            </p>

          </section>

          {/* HONEYPOT */}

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

            <label htmlFor="booking-website">
              Website
            </label>

            <input
              id="booking-website"
              name="website"
              value={website}
              onChange={(event) =>
                setWebsite(event.target.value)
              }
              tabIndex={-1}
              autoComplete="off"
            />

          </div>

          {/* BUCHUNGSÜBERSICHT */}

          <section style={panel}>

            <h2 style={{ marginTop: 0 }}>
              Deine Buchungsübersicht
            </h2>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '15px 0'
              }}
            >

              <span>
                {participants}{' '}
                {participants === 1
                  ? 'Person'
                  : 'Personen'}
                {' × '}
                {formatPrice(unitPrice)}
              </span>

              <strong>
                {formatPrice(totalPrice)}
              </strong>

            </div>

            <div
              style={{
                borderTop: `1px solid ${sage}`,
                paddingTop: '20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >

              <strong>
                {needsWaitlist
                  ? 'Voraussichtlicher Gesamtpreis'
                  : 'Gesamtbetrag'}
              </strong>

              <strong
                style={{
                  fontSize: '26px',
                  color: olive
                }}
              >
                {formatPrice(totalPrice)}
              </strong>

            </div>

            {needsWaitlist ? (

              <p style={{ lineHeight: 1.7 }}>
                Die Wartelistenanmeldung ist
                noch keine bestätigte Buchung.
              </p>

            ) : unitPrice > 0 ? (

              <p style={{ lineHeight: 1.7 }}>
                Die Zahlung erfolgt separat.
                Es wird momentan keine
                Online-Zahlung ausgelöst.
              </p>

            ) : (

              <p style={{ color: olive }}>
                Diese Veranstaltung ist kostenlos.
              </p>

            )}

          </section>

          {/* STORNIERUNGSBEDINGUNGEN */}

          <section
            style={{
              ...panel,
              background: light
            }}
          >

            <h2 style={{ marginTop: 0 }}>
              Stornierungsbedingungen
            </h2>

            <p style={{ lineHeight: 1.8 }}>
              {cancellationText}
            </p>

          </section>

          {/* AGB UND DATENSCHUTZ */}

          <section style={panel}>

            <h2 style={{ marginTop: 0 }}>
              AGB & Datenschutz
            </h2>

            <label
              style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start',
                lineHeight: 1.7,
                marginBottom: '20px'
              }}
            >

              <input
                type="checkbox"
                checked={agbAccepted}
                onChange={(event) =>
                  setAgbAccepted(
                    event.target.checked
                  )
                }
                required
                style={{
                  accentColor: olive,
                  width: '20px',
                  height: '20px',
                  flexShrink: 0
                }}
              />

              <span>
                Ich akzeptiere die{' '}
                <Link
                  href="/agb"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: olive }}
                >
                  Allgemeinen Geschäftsbedingungen
                </Link>
                {' '}und die angegebenen
                Stornierungsbedingungen. *
              </span>

            </label>

            <label
              style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start',
                lineHeight: 1.7
              }}
            >

              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(event) =>
                  setPrivacyAccepted(
                    event.target.checked
                  )
                }
                required
                style={{
                  accentColor: olive,
                  width: '20px',
                  height: '20px',
                  flexShrink: 0
                }}
              />

              <span>
                Ich habe die{' '}
                <Link
                  href="/datenschutz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: olive }}
                >
                  Datenschutzerklärung
                </Link>
                {' '}zur Kenntnis genommen. *
              </span>

            </label>

          </section>

        </fieldset>

        {/* FEHLERMELDUNG */}

        {error && (

          <div
            role="alert"
            style={{
              ...panel,
              background: '#FFF1EF',
              borderColor: red,
              color: red,
              lineHeight: 1.7
            }}
          >
            {error}
          </div>

        )}

        {uncertain && (

          <p
            style={{
              color: brown,
              lineHeight: 1.7
            }}
          >
            Bitte lade die Seite nicht neu und
            erstelle keine weitere Buchung,
            solange der Status unklar ist.
            Verwende die Schaltfläche unten,
            um dieselbe Anfrage erneut zu senden.
          </p>

        )}

        {/* BUCHUNGSBUTTON */}

        <button
          type="submit"
          disabled={
            busy ||
            (!uncertain &&
              (!canBook ||
                !agbAccepted ||
                !privacyAccepted))
          }
          style={{
            ...button,
            opacity:
              busy ||
              (!uncertain &&
                (!canBook ||
                  !agbAccepted ||
                  !privacyAccepted))
                ? 0.5
                : 1,
            cursor:
              busy ||
              (!uncertain &&
                (!canBook ||
                  !agbAccepted ||
                  !privacyAccepted))
                ? 'not-allowed'
                : 'pointer'
          }}
        >

          {busy
            ? 'Deine Anfrage wird verarbeitet …'
            : uncertain
              ? 'Dieselbe Anfrage erneut senden'
              : needsWaitlist
                ? 'Auf die Warteliste setzen →'
                : unitPrice === 0
                  ? 'Kostenlos verbindlich buchen →'
                  : 'Zahlungspflichtig buchen →'}

        </button>

        <p
          style={{
            textAlign: 'center',
            fontSize: '13px',
            lineHeight: 1.7,
            marginTop: '18px'
          }}
        >
          🔒 Deine Daten werden verschlüsselt
          übertragen.
        </p>

      </form>

      <div
        style={{
          textAlign: 'center',
          marginTop: '30px'
        }}
      >

        <p>Du hast Fragen zu deiner Buchung?</p>

        <Link
          href="/kontakt"
          style={{ color: olive }}
        >
          Kontaktiere uns gerne.
        </Link>

      </div>

    </div>
  );
}
