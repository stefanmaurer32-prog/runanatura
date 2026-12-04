
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../lib/supabase/client';
import CategoryForm from './CategoryForm';
import type { OfferCategory } from './offer-category';

const nameOrder = new Intl.Collator('de-CH');
const categoryOrder = (a: OfferCategory, b: OfferCategory) =>
  a.sort_order - b.sort_order || nameOrder.compare(a.name, b.name);

type Offer = {
  id: string;
  category_id: string;
  title: string;
  slug: string;
  subtitle: string | null;
  short_description: string | null;
  image_url: string | null;
  price: number;
  currency: string;
  duration_minutes: number;
  max_participants: number;
  location: string | null;
  location_type: string;
  booking_enabled: boolean;
  waitlist_enabled: boolean;
  featured: boolean;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
};

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C',
  white: '#FFFFFF'
};

const panelStyle: CSSProperties = {
  background: 'rgba(255,255,255,0.65)',
  border: '1px solid #B6C0A1',
  borderRadius: '22px',
  padding: '22px'
};

const buttonStyle: CSSProperties = {
  display: 'inline-block',
  background: colors.olive,
  color: colors.white,
  border: 'none',
  borderRadius: '25px',
  padding: '12px 22px',
  textDecoration: 'none',
  fontFamily: 'inherit',
  fontSize: '14px',
  cursor: 'pointer',
  textAlign: 'center'
};

const fieldStyle: CSSProperties = {
  width: '100%',
  padding: '12px 15px',
  border: '1px solid #B6C0A1',
  borderRadius: '15px',
  background: '#FFFFFF',
  color: colors.green,
  fontFamily: 'inherit',
  fontSize: '14px',
  boxSizing: 'border-box'
};

const statusLabels = {
  draft: 'Entwurf',
  published: 'Veröffentlicht',
  archived: 'Archiviert'
};

function formatPrice(price: number) {

  if (Number(price) === 0) {
    return 'Kostenlos';
  }

  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF'
  }).format(Number(price));

}

function formatDuration(minutes: number) {

  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;

  if (hours === 0) {
    return `${remaining} Min.`;
  }

  if (remaining === 0) {
    return `${hours} Std.`;
  }

  return `${hours} Std. ${remaining} Min.`;

}

function statusStyle(
  status: Offer['status']
): CSSProperties {

  if (status === 'published') {
    return {
      background: '#E5E9D8',
      color: '#536B32'
    };
  }

  if (status === 'archived') {
    return {
      background: '#E8E8E8',
      color: '#666666'
    };
  }

  return {
    background: '#F4E7CE',
    color: '#98603C'
  };

}

export default function OffersPage() {

  const [supabase] = useState(
    () => createClient()
  );

  const [categories, setCategories] =
    useState<OfferCategory[]>([]);
  const [categoryEditor, setCategoryEditor] = useState<string | null>(null);

  const [offers, setOffers] =
    useState<Offer[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [authorized, setAuthorized] =
    useState(false);

  const [message, setMessage] =
    useState('');

  const [messageError, setMessageError] =
    useState(false);

  const [search, setSearch] =
    useState('');

  const [categoryFilter, setCategoryFilter] =
    useState('all');

  const [statusFilter, setStatusFilter] =
    useState('all');

  const [busy, setBusy] =
    useState<string | null>(null);

  const [sortBy, setSortBy] =
    useState('newest');


  // ========================================
  // DATEN LADEN
  // ========================================

  async function loadData(): Promise<boolean> {

    setLoading(true);
    setMessage('');
    setMessageError(false);

    try {

      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser();

      if (authError || !user) {

        setAuthorized(false);
        setCategories([]);
        setOffers([]);

        setMessage(
          'Bitte melde dich zuerst an.'
        );

        setMessageError(true);

        return false;

      }

      const {
        data: role,
        error: roleError
      } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .single();

      if (
        roleError ||
        !role ||
        !['admin', 'superadmin']
          .includes(role.role)
      ) {

        setAuthorized(false);
        setCategories([]);
        setOffers([]);

        setMessage('Zugriff verweigert.');
        setMessageError(true);

        return false;

      }

      setAuthorized(true);

      const [
        categoryResult,
        offerResult
      ] = await Promise.all([

        supabase
          .from('offer_categories')
          .select('*')
          .order('sort_order'),

        supabase
          .from('offers')
          .select('*')
          .order('created_at', {
            ascending: false
          })

      ]);

      if (categoryResult.error) {
        throw categoryResult.error;
      }

      if (offerResult.error) {
        throw offerResult.error;
      }

      setCategories(
        (categoryResult.data || []).sort(categoryOrder)
      );

      setOffers(
        offerResult.data || []
      );

      return true;

    } catch (error) {

      console.error(error);

      setMessage(
        'Die Angebote konnten nicht geladen werden.'
      );

      setMessageError(true);

      return false;

    } finally {

      setLoading(false);

    }

  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!loading && window.location.hash === '#angebotskategorien') {
      document.getElementById('angebotskategorien')?.scrollIntoView();
    }
  }, [loading]);

  function categorySaved(category: OfferCategory) {
    setCategories(existing => [...existing.filter(item => item.id !== category.id), category].sort(categoryOrder));
    setCategoryEditor(null);
    setMessage(`Kategorie «${category.name}» gespeichert.`);
    setMessageError(false);
    document.getElementById('angebotskategorien')?.focus();
  }


  // ========================================
  // ANGEBOT ARCHIVIEREN
  // ========================================

  async function archiveOffer(offer: Offer) {

    if (busy) return;

    const confirmed = window.confirm(
      `Möchtest du "${offer.title}" archivieren? Das Angebot wird deaktiviert und kann später wiederhergestellt werden.`
    );

    if (!confirmed) return;

    setBusy(offer.id);
    setMessage('');
    setMessageError(false);

    try {

      const { error } = await supabase
        .from('offers')
        .update({
          status: 'archived',
          booking_enabled: false
        })
        .eq('id', offer.id)
        .neq('status', 'archived')
        .select('id')
        .single();

      if (error) throw error;

      const refreshed = await loadData();

      if (refreshed) {

        setMessage(
          'Das Angebot wurde erfolgreich archiviert.'
        );

        setMessageError(false);

      } else {

        setMessage(
          'Das Angebot wurde archiviert, aber die Übersicht konnte nicht aktualisiert werden. Bitte lade die Seite neu.'
        );

        setMessageError(true);

      }

    } catch (error) {

      console.error(error);

      setMessage(
        'Das Angebot konnte nicht archiviert werden.'
      );

      setMessageError(true);

    } finally {

      setBusy(null);

    }

  }


  // ========================================
  // ANGEBOT WIEDERHERSTELLEN
  // ========================================

  async function restoreOffer(offer: Offer) {

    if (busy) return;

    const confirmed = window.confirm(
      `Möchtest du "${offer.title}" als Entwurf wiederherstellen?`
    );

    if (!confirmed) return;

    setBusy(offer.id);
    setMessage('');
    setMessageError(false);

    try {

      const { error } = await supabase
        .from('offers')
        .update({
          status: 'draft',
          published_at: null,
          booking_enabled: false
        })
        .eq('id', offer.id)
        .eq('status', 'archived')
        .select('id')
        .single();

      if (error) throw error;

      const refreshed = await loadData();

      if (refreshed) {

        setMessage(
          'Das Angebot wurde als Entwurf wiederhergestellt.'
        );

        setMessageError(false);

      } else {

        setMessage(
          'Das Angebot wurde wiederhergestellt, aber die Übersicht konnte nicht aktualisiert werden. Bitte lade die Seite neu.'
        );

        setMessageError(true);

      }

    } catch (error) {

      console.error(error);

      setMessage(
        'Die Wiederherstellung ist fehlgeschlagen.'
      );

      setMessageError(true);

    } finally {

      setBusy(null);

    }

  }


  // ========================================
  // FILTER UND STATISTIKEN
  // ========================================

  const publishedCount = offers.filter(
    offer => offer.status === 'published'
  ).length;

  const draftCount = offers.filter(
    offer => offer.status === 'draft'
  ).length;

  const archivedCount = offers.filter(
    offer => offer.status === 'archived'
  ).length;

  const filteredOffers = offers

    .filter(offer => {

      const searchText = [
        offer.title,
        offer.subtitle,
        offer.short_description,
        offer.location
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch =
        searchText.includes(
          search.trim().toLowerCase()
        );

      const matchesCategory =
        categoryFilter === 'all' ||
        offer.category_id === categoryFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        offer.status === statusFilter;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus
      );

    })

    .sort((a, b) => {

      if (sortBy === 'title') {
        return a.title.localeCompare(
          b.title,
          'de-CH'
        );
      }

      if (sortBy === 'price-asc') {
        return Number(a.price) -
          Number(b.price);
      }

      if (sortBy === 'price-desc') {
        return Number(b.price) -
          Number(a.price);
      }

      return (
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime()
      );

    });


  // ========================================
  // LADEANZEIGE
  // ========================================

  if (loading) {

    return (
      <section
        style={{
          ...panelStyle,
          textAlign: 'center',
          margin: '30px auto'
        }}
      >
        <h2>Angebote werden geladen ...</h2>
        <p>Bitte einen Moment warten.</p>
      </section>
    );

  }


  // ========================================
  // ZUGRIFFSKONTROLLE
  // ========================================

  if (!authorized) {

    return (
      <section
        style={{
          ...panelStyle,
          textAlign: 'center'
        }}
      >

        <h1>Zugriff verweigert</h1>

        <p>{message}</p>

        <Link
          href="/admin/login"
          style={buttonStyle}
        >
          Zur Anmeldung
        </Link>

      </section>
    );

  }


  // ========================================
  // ANGEBOTSÜBERSICHT
  // ========================================

  return (

    <section
      style={{
        maxWidth: '1400px',
        margin: '25px auto',
        color: colors.green
      }}
    >

      {/* KOPFBEREICH */}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '25px'
        }}
      >

        <div>

          <Link
            href="/admin"
            style={{
              color: colors.olive,
              fontSize: '14px'
            }}
          >
            ← Zur Administration
          </Link>

          <h1
            style={{
              fontSize: 'clamp(26px, 4vw, 40px)',
              marginTop: '15px'
            }}
          >
            Coaching & Workshops
          </h1>

          <p>
            Verwalte deine Angebote,
            Coachings und Naturworkshops.
          </p>

        </div>

        {/* NEUES ANGEBOT ERSTELLEN */}

        <Link
          href="/admin/angebote/neu"
          style={buttonStyle}
        >
          + Neues Angebot
        </Link>

      </div>


      {/* STATUSMELDUNG */}

      {message && (

        <div
          role={messageError ? 'alert' : 'status'}
          style={{
            ...panelStyle,
            background:
              messageError
                ? '#FBE8E4'
                : colors.light,
            color:
              messageError
                ? '#A13B30'
                : colors.green,
            marginBottom: '20px'
          }}
        >
          {message}
        </div>

      )}


      {/* STATISTIKEN */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '15px',
          marginBottom: '30px'
        }}
      >

        {[
          {
            label: 'Alle Angebote',
            value: offers.length,
            filter: 'all',
            icon: '🌿'
          },
          {
            label: 'Veröffentlicht',
            value: publishedCount,
            filter: 'published',
            icon: '✓'
          },
          {
            label: 'Entwürfe',
            value: draftCount,
            filter: 'draft',
            icon: '✏️'
          },
          {
            label: 'Archiviert',
            value: archivedCount,
            filter: 'archived',
            icon: '📦'
          }
        ].map(item => (

          <button
            type="button"
            key={item.filter}
            onClick={() => {
              setStatusFilter(item.filter);
              setCategoryFilter('all');
              setSearch('');
            }}
            style={{
              ...panelStyle,
              color: colors.green,
              textAlign: 'left',
              cursor: 'pointer',
              fontFamily: 'inherit',
              background:
                statusFilter === item.filter
                  ? colors.light
                  : 'rgba(255,255,255,0.65)'
            }}
          >

            <div style={{ fontSize: '25px' }}>
              {item.icon}
            </div>

            <div
              style={{
                fontSize: '30px',
                fontWeight: 700,
                margin: '8px 0'
              }}
            >
              {item.value}
            </div>

            <div style={{ fontSize: '14px' }}>
              {item.label}
            </div>

          </button>

        ))}

      </div>


      {/* KATEGORIEN */}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '20px' }}>
        <h2 id="angebotskategorien" tabIndex={-1} style={{ margin: 0 }}>Angebotskategorien</h2>
        <button type="button" style={buttonStyle} onClick={() => setCategoryEditor('new')}>+ Kategorie hinzufügen</button>
      </div>

      {categoryEditor && (
        <CategoryForm
          key={categoryEditor}
          category={categories.find(item => item.id === categoryEditor) ?? null}
          nextOrder={Math.min(99999, Math.max(0, ...categories.map(item => item.sort_order)) + 10)}
          onSaved={categorySaved}
          onClose={() => {
            setCategoryEditor(null);
            document.getElementById('angebotskategorien')?.focus();
          }}
          panelStyle={panelStyle}
          fieldStyle={fieldStyle}
          buttonStyle={buttonStyle}
        />
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '15px',
          marginBottom: '30px'
        }}
      >

        {categories.map(category => {

          const count = offers.filter(
            offer =>
              offer.category_id === category.id &&
              offer.status !== 'archived'
          ).length;

          return (

            <div key={category.id} style={{ display: 'grid', gridTemplateRows: '1fr auto', gap: '8px' }}>
            <button
              type="button"
              aria-pressed={categoryFilter === category.id}
              onClick={() => {
                setCategoryFilter(
                  categoryFilter === category.id
                    ? 'all'
                    : category.id
                );
                setStatusFilter('all');
              }}
              style={{
                ...panelStyle,
                color: colors.green,
                textAlign: 'center',
                fontFamily: 'inherit',
                cursor: 'pointer',
                background:
                  categoryFilter === category.id
                    ? colors.light
                    : 'rgba(255,255,255,0.65)'
              }}
            >

              {category.image_url ? (

                <img
                  src={category.image_url}
                  alt={category.name}
                  style={{
                    width: '110px',
                    height: '110px',
                    objectFit: 'contain',
                    marginBottom: '10px'
                  }}
                />

              ) : (

                <div
                  style={{
                    height: '120px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '48px'
                  }}
                >
                  {category.icon || '🌿'}
                </div>

              )}

              <h3
                style={{
                  fontSize: '17px',
                  margin: '5px 0'
                }}
              >
                {category.name}
              </h3>

              <p
                style={{
                  fontSize: '13px',
                  margin: '8px 0'
                }}
              >
                {count} Angebote
              </p>

              {!category.active && (
                <small>Deaktiviert</small>
              )}

            </button>
            <button
              type="button"
              style={{ ...buttonStyle, background: 'transparent', color: colors.olive, border: `1px solid ${colors.sage}` }}
              aria-label={`Kategorie «${category.name}» bearbeiten`}
              onClick={() => setCategoryEditor(category.id)}
            >
              Bearbeiten
            </button>
            </div>

          );

        })}

      </div>


      {/* SUCHEN UND FILTERN */}

      <div
        style={{
          ...panelStyle,
          marginBottom: '25px'
        }}
      >

        <h2
          style={{
            fontSize: '22px',
            marginTop: 0
          }}
        >
          Angebote suchen und filtern
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px'
          }}
        >

          <input
            type="search"
            aria-label="Angebote suchen"
            placeholder="Angebot suchen ..."
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
            style={fieldStyle}
          />

          <select
            aria-label="Kategorie filtern"
            value={categoryFilter}
            onChange={event =>
              setCategoryFilter(event.target.value)
            }
            style={fieldStyle}
          >

            <option value="all">
              Alle Kategorien
            </option>

            {categories.map(category => (

              <option
                key={category.id}
                value={category.id}
              >
                {category.name}
              </option>

            ))}

          </select>

          <select
            aria-label="Status filtern"
            value={statusFilter}
            onChange={event =>
              setStatusFilter(event.target.value)
            }
            style={fieldStyle}
          >

            <option value="all">
              Alle Status
            </option>

            <option value="published">
              Veröffentlicht
            </option>

            <option value="draft">
              Entwürfe
            </option>

            <option value="archived">
              Archiviert
            </option>

          </select>

          <select
            aria-label="Sortierung"
            value={sortBy}
            onChange={event =>
              setSortBy(event.target.value)
            }
            style={fieldStyle}
          >

            <option value="newest">
              Neueste zuerst
            </option>

            <option value="title">
              Name A–Z
            </option>

            <option value="price-asc">
              Preis aufsteigend
            </option>

            <option value="price-desc">
              Preis absteigend
            </option>

          </select>

        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginTop: '15px'
          }}
        >

          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setStatusFilter('all');
              setSortBy('newest');
            }}
            style={{
              ...buttonStyle,
              background: 'transparent',
              border: '1px solid #536B32',
              color: colors.olive
            }}
          >
            Filter zurücksetzen
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void loadData()}
            style={{
              ...buttonStyle,
              background: 'transparent',
              border: '1px solid #536B32',
              color: colors.olive,
              opacity: busy ? 0.5 : 1
            }}
          >
            ↻ Aktualisieren
          </button>

        </div>

      </div>


      {/* ANGEBOTSLISTE */}

      <h2>
        Meine Angebote ({filteredOffers.length})
      </h2>

      {filteredOffers.length === 0 ? (

        <div
          style={{
            ...panelStyle,
            textAlign: 'center',
            padding: '45px 20px',
            marginTop: '20px'
          }}
        >

          <div
            style={{
              fontSize: '55px',
              marginBottom: '15px'
            }}
          >
            🌿
          </div>

          <h2>
            {offers.length === 0
              ? 'Noch keine Angebote vorhanden'
              : 'Keine passenden Angebote gefunden'}
          </h2>

          <p>
            {offers.length === 0
              ? 'Erstelle jetzt dein erstes Coaching, deinen ersten Workshop oder deine erste Veranstaltung.'
              : 'Passe deine Such- oder Filtereinstellungen an.'}
          </p>

          {offers.length === 0 && !messageError && (

            <Link
              href="/admin/angebote/neu"
              style={{
                ...buttonStyle,
                marginTop: '15px'
              }}
            >
              + Erstes Angebot erstellen
            </Link>

          )}

        </div>

      ) : (

        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
            gap: '20px',
            marginTop: '20px'
          }}
        >

          {filteredOffers.map(offer => {

            const category = categories.find(
              item => item.id === offer.category_id
            );

            return (

              <article
                key={offer.id}
                style={{
                  ...panelStyle,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >

                {/* ANGEBOTSBILD */}

                {offer.image_url && (

                  <img
                    src={offer.image_url}
                    alt={offer.title}
                    style={{
                      width: '100%',
                      height: '200px',
                      objectFit: 'contain',
                      borderRadius: '15px'
                    }}
                  />

                )}

                {/* STATUS */}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }}
                >

                  <span
                    style={{
                      ...statusStyle(offer.status),
                      padding: '6px 12px',
                      borderRadius: '20px',
                      fontSize: '12px'
                    }}
                  >
                    {statusLabels[offer.status]}
                  </span>

                  {offer.featured && (

                    <span
                      style={{
                        background: '#F4E7CE',
                        color: colors.brown,
                        padding: '6px 12px',
                        borderRadius: '20px',
                        fontSize: '12px'
                      }}
                    >
                      ★ Empfohlen
                    </span>

                  )}

                </div>

                <small>
                  {category?.name ||
                    'Keine Kategorie'}
                </small>

                <h2
                  style={{
                    fontSize: '22px',
                    margin: 0
                  }}
                >
                  {offer.title}
                </h2>

                {offer.subtitle && (
                  <p>{offer.subtitle}</p>
                )}

                {offer.short_description && (

                  <p
                    style={{
                      fontSize: '14px'
                    }}
                  >
                    {offer.short_description}
                  </p>

                )}

                <div
                  style={{
                    fontSize: '23px',
                    fontWeight: 700,
                    color: colors.olive
                  }}
                >
                  {formatPrice(offer.price)}
                </div>

                {Number(offer.price) > 0 && (

                  <small>
                    Preis pro Person
                  </small>

                )}

                <div
                  style={{
                    display: 'grid',
                    gap: '8px',
                    fontSize: '14px'
                  }}
                >

                  <div>
                    🕒 {formatDuration(
                      offer.duration_minutes
                    )}
                  </div>

                  <div>
                    👥 Max. {offer.max_participants}
                    {' '}
                    {offer.max_participants === 1
                      ? 'Person'
                      : 'Personen'}
                  </div>

                  <div>
                    📍 {
                      offer.location_type === 'online'
                        ? 'Online'
                        : offer.location ||
                          'Ort noch nicht festgelegt'
                    }
                  </div>

                  <div>
                    {
                      offer.booking_enabled
                        ? '✓ Buchung vorgesehen'
                        : '○ Buchung deaktiviert'
                    }
                  </div>

                  {offer.waitlist_enabled && (
                    <div>
                      ✓ Warteliste vorgesehen
                    </div>
                  )}

                </div>


                {/* AKTIONEN */}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginTop: 'auto',
                    paddingTop: '15px'
                  }}
                >

                  {/* ANGEBOT BEARBEITEN */}

                  {busy === null ? (

                    <Link
                      href={`/admin/angebote/${offer.id}`}
                      style={buttonStyle}
                    >
                      {offer.status === 'archived'
                        ? 'Ansehen'
                        : 'Bearbeiten'}
                    </Link>

                  ) : (

                    <button
                      type="button"
                      disabled
                      style={{
                        ...buttonStyle,
                        opacity: 0.5,
                        cursor: 'not-allowed'
                      }}
                    >
                      {offer.status === 'archived'
                        ? 'Ansehen'
                        : 'Bearbeiten'}
                    </button>

                  )}


                  {/* WIEDERHERSTELLEN */}

                  {offer.status === 'archived' ? (

                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void restoreOffer(offer)
                      }
                      style={{
                        ...buttonStyle,
                        background: colors.brown,
                        opacity: busy ? 0.5 : 1
                      }}
                    >
                      {
                        busy === offer.id
                          ? 'Bitte warten ...'
                          : 'Wiederherstellen'
                      }
                    </button>

                  ) : (

                    /* ARCHIVIEREN */

                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void archiveOffer(offer)
                      }
                      style={{
                        ...buttonStyle,
                        background: 'transparent',
                        border: '1px solid #98603C',
                        color: colors.brown,
                        opacity: busy ? 0.5 : 1
                      }}
                    >
                      {
                        busy === offer.id
                          ? 'Bitte warten ...'
                          : 'Archivieren'
                      }
                    </button>

                  )}

                </div>

              </article>

            );

          })}

        </div>

      )}


      {/* ABSCHLUSS */}

      <div
        style={{
          textAlign: 'center',
          margin: '40px 0 20px',
          fontSize: '13px',
          color: colors.olive
        }}
      >
        RUNA NATURA · Coaching & Workshopverwaltung
      </div>

    </section>

  );

}
