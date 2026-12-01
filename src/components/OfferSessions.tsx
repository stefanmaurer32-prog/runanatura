
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../lib/supabase/client';


// ============================================
// RUNA NATURA
// TERMINVERWALTUNG IM ANGEBOTSEDITOR
// ============================================

type Session = {
  id: string;
  starts_at: string;
  ends_at: string;
  recurrence_id: string | null;

  status:
    | 'draft'
    | 'scheduled'
    | 'cancelled'
    | 'completed';

  max_participants: number;
  price_override: number | null;
  location: string | null;
};

const labels = {
  draft: 'Entwurf',
  scheduled: 'Geplant',
  cancelled: 'Abgesagt',
  completed: 'Abgeschlossen'
};

const panel: CSSProperties = {
  background: 'rgba(255,255,255,.75)',
  border: '1px solid #B6C0A1',
  borderRadius: 22,
  padding: 22,
  marginBottom: 22
};

const button: CSSProperties = {
  display: 'inline-block',
  background: '#536B32',
  color: '#fff',
  border: 0,
  borderRadius: 25,
  padding: '12px 18px',
  textDecoration: 'none',
  fontFamily: 'inherit',
  fontSize: 14,
  cursor: 'pointer'
};

const row: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 12,
  alignItems: 'center'
};

const date = (v: string) =>
  new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: 'Europe/Zurich',
      dateStyle: 'long',
      timeStyle: 'short'
    }
  ).format(new Date(v));

const price = (v: number) =>
  new Intl.NumberFormat(
    'de-CH',
    {
      style: 'currency',
      currency: 'CHF'
    }
  ).format(v);


// ============================================
// HAUPTKOMPONENTE
// ============================================

export default function OfferSessions({

  offerId,
  disabled

}: {

  offerId: string;
  disabled: boolean;

}) {

  const [supabase] = useState(
    () => createClient()
  );

  const [sessions, setSessions] =
    useState<Session[]>([]);

  const [standardPrice, setStandardPrice] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [revision, setRevision] =
    useState(0);

  const [limit, setLimit] =
    useState(10);


// ============================================
// TERMINE AUS SUPABASE LADEN
// ============================================

  useEffect(() => {

    let active = true;

    async function load() {

      setLoading(true);
      setError('');

      try {

        const offer = await supabase

          .from('offers')
          .select('price')
          .eq('id', offerId)
          .single();

        if (offer.error) {
          throw offer.error;
        }

        const all: Session[] = [];

        for (
          let offset = 0;
          ;
          offset += 200
        ) {

          const result = await supabase

            .from('offer_sessions')

            .select(
              'id,starts_at,ends_at,recurrence_id,status,max_participants,price_override,location'
            )

            .eq('offer_id', offerId)

            .order('starts_at')

            .order('id')

            .range(
              offset,
              offset + 199
            );

          if (result.error) {
            throw result.error;
          }

          const items =
            result.data || [];

          all.push(...items);

          if (items.length < 200) {
            break;
          }

        }

        if (active) {

          setSessions(all);

          setStandardPrice(
            Number(offer.data.price)
          );

        }

      } catch (e) {

        console.error(e);

        if (active) {

          setError(
            'Termine konnten nicht geladen werden.'
          );

        }

      } finally {

        if (active) {

          setLoading(false);

        }

      }

    }

    void load();

    return () => {

      active = false;

    };

  }, [
    offerId,
    revision,
    supabase
  ]);


// ============================================
// VERLINKUNGEN
// ============================================

  const base =
    `/admin/termine?offer=${encodeURIComponent(offerId)}`;

  const series =
    `/admin/termine/serien?offer=${encodeURIComponent(offerId)}`;

  function action(
    href: string,
    label: string
  ) {

    return disabled ? (

      <button
        type="button"
        disabled
        style={{
          ...button,
          opacity: .5,
          cursor: 'not-allowed'
        }}
      >
        {label}
      </button>

    ) : (

      <Link
        href={href}
        style={button}
      >
        {label}
      </Link>

    );

  }


// ============================================
// DARSTELLUNG
// ============================================

  return (

    <section style={panel}>

      <h2>📅 Termine & Veranstaltungen</h2>

      <p>

        Termine für dieses Angebot
        erstellen und verwalten.

      </p>

      {disabled && (

        <p>

          Speichere Änderungen zuerst.
          Archivierte Angebote können
          hier nicht bearbeitet werden.

        </p>

      )}


      {/* TERMINBUTTONS */}

      <div style={row}>

        {action(
          `${base}&new=1`,
          '+ Einzeltermin erstellen'
        )}

        {action(
          `${series}&new=1`,
          '↻ Terminserie erstellen'
        )}

        {action(
          base,
          'Alle Termine verwalten'
        )}

      </div>


      {/* BESTEHENDE TERMINE */}

      <h3>Bestehende Termine</h3>

      <button
        type="button"
        style={button}
        disabled={loading}
        onClick={() =>
          setRevision(n => n + 1)
        }
      >

        ↻ Aktualisieren

      </button>

      {loading ? (

        <p>

          Termine werden geladen …

        </p>

      ) : error ? (

        <p role="alert">

          {error}

        </p>

      ) : (

        <>

          {/* STATISTIK */}

          <p>

            {sessions.filter(
              s =>
                s.status === 'scheduled' &&
                Date.parse(s.starts_at) >
                  Date.now()
            ).length}

            {' '}bevorstehend ·{' '}

            {sessions.filter(
              s => s.status === 'draft'
            ).length}

            {' '}Entwürfe ·{' '}

            {sessions.filter(
              s => s.status === 'cancelled'
            ).length}

            {' '}abgesagt

          </p>

          {!sessions.length && (

            <p>

              Noch keine Termine vorhanden.

            </p>

          )}


          {/* TERMINLISTE */}

          {sessions
            .slice(0, limit)
            .map(s => (

              <article
                key={s.id}
                style={{
                  ...panel,
                  padding: 15,
                  marginBottom: 12
                }}
              >

                <strong>

                  {date(s.starts_at)}

                  {' – '}

                  {date(s.ends_at)}

                  {' Uhr'}

                </strong>

                <p>

                  {labels[s.status]}

                  {' · '}

                  {s.recurrence_id

                    ? 'Serientermin'

                    : 'Einzeltermin'}

                  {' · Max. '}

                  {s.max_participants}

                  {' Personen · '}

                  {price(
                    s.price_override ??
                    standardPrice
                  )}

                </p>

                {s.location && (

                  <p>

                    {s.location}

                  </p>

                )}


                {/* TERMINAKTIONEN */}

                <div style={row}>

                  {[
                    'draft',
                    'scheduled'
                  ].includes(s.status) &&

                    action(

                      `${base}&edit=${encodeURIComponent(s.id)}`,

                      'Bearbeiten'

                    )

                  }

                  {action(

                    `${base}#termin-${s.id}`,

                    'Termin verwalten'

                  )}

                </div>

              </article>

            ))}


          {/* WEITERE TERMINE */}

          {limit < sessions.length && (

            <button

              type="button"

              style={button}

              onClick={() =>
                setLimit(n => n + 10)
              }

            >

              Weitere Termine anzeigen

            </button>

          )}

        </>

      )}

    </section>

  );

}
