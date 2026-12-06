
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '../../../lib/supabase/client';
import { websitePageSlug as createSlug } from '../../../lib/website-page-slug';

type CmsPage = {
  id: string;
  title: string;
  slug: string;
  seo_title: string | null;
  seo_description: string | null;
  status: string;
  sort_order: number;
};

const domain = 'https://www.runanatura.ch';

const reservedSlugs = [
  'admin',
  'api',
  'auth',
  'images',
  'favicon-ico',
  'robots-txt',
  'sitemap-xml',
];

const inputStyle = {
  width: '100%',
  padding: '13px',
  border: '1px solid #B6C0A1',
  borderRadius: '10px',
  background: '#FFFFFF',
  marginBottom: '15px',
  boxSizing: 'border-box' as const,
};

const cardStyle = {
  background: '#FFFFFF',
  border: '1px solid #B6C0A1',
  borderRadius: '20px',
  padding: '25px',
  marginBottom: '20px',
};

function databaseError(error: {
  code?: string;
  message: string;
}) {
  if (error.code === '23505') {
    return 'Dieser Seitenname existiert bereits.';
  }

  if (error.code === '42501') {
    return 'Supabase verweigert den Zugriff. Bitte überprüfe die Administratorrechte und RLS-Regeln.';
  }

  if (
    error.code === '42P01' ||
    error.code === 'PGRST205'
  ) {
    return 'Die CMS-Datenbanktabelle wurde nicht gefunden.';
  }

  if (error.code === '23514') {
    return 'Die Eingaben entsprechen nicht den Datenbankregeln.';
  }

  return `Datenbankfehler: ${error.message}`;
}

export default function WebsitePages({ faqOnly = false, compassSlug }: { faqOnly?: boolean; compassSlug?: string }) {
  const [supabase] = useState(() => createClient());

  const [pages, setPages] = useState<CmsPage[]>([]);
  const scopedPages = pages.filter(page => faqOnly === (page.slug === 'faq'));
  const [title, setTitle] = useState(faqOnly ? 'Häufige Fragen' : '');
  const [slug, setSlug] = useState(faqOnly ? 'faq' : '');
  const [manualSlug, setManualSlug] = useState(faqOnly);

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  async function loadPages() {
    const { data, error } = await supabase
      .from('cms_pages')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('title', { ascending: true });

    if (error) {
      setError(databaseError(error));
      return;
    }

    setPages(data || []);
  }

  useEffect(() => {
    async function init() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          window.location.replace('/admin/login');
          return;
        }

        const { data: role, error: roleError } =
          await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .single();

        if (roleError) {
          setError(databaseError(roleError));
          return;
        }

        if (
          !role ||
          !['admin', 'superadmin'].includes(role.role)
        ) {
          window.location.replace('/admin');
          return;
        }

        setAllowed(true);

        await loadPages();
      } catch {
        setError('Verbindung zu Supabase fehlgeschlagen.');
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [supabase]);

  useEffect(() => {
    if (loading || !allowed || pages.length === 0) return;
    const target = window.location.hash.slice(1);
    if (!target.startsWith('seo-')) return;
    document.getElementById(target)?.scrollIntoView({ block: 'center' });
  }, [allowed, loading, pages.length]);

  function changeTitle(value: string) {
    setTitle(value);

    if (!manualSlug) {
      setSlug(createSlug(value));
    }
  }

  async function addPage(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busy) return;

    setMessage('');
    setError('');

    const cleanTitle = title.trim();
    const cleanSlug = faqOnly ? 'faq' : createSlug(slug);

    if (!cleanTitle) {
      setError('Bitte gib einen Seitentitel ein.');
      return;
    }

    if (!cleanSlug) {
      setError('Bitte gib einen gültigen Seitennamen ein.');
      return;
    }

    if (!faqOnly && cleanSlug === 'faq') {
      setError('Die Adresse /faq wird im Menüpunkt «FAQ» verwaltet.');
      return;
    }

    if (reservedSlugs.includes(cleanSlug)) {
      setError('Dieser Seitenname ist für das System reserviert.');
      return;
    }

    if (pages.some((page) => page.slug === cleanSlug)) {
      setError(
        `Die Seite "${cleanSlug}" existiert bereits.`
      );
      return;
    }

    setBusy(true);

    try {
      const nextOrder =
        Math.max(
          0,
          ...pages.map((page) => page.sort_order || 0)
        ) + 1;

      const { data, error } = await supabase
        .from('cms_pages')
        .insert({
          title: cleanTitle,
          slug: cleanSlug,
          seo_title: `${cleanTitle} | RUNA NATURA`.slice(0, 70),
          seo_description: '',
          status: 'draft',
          sort_order: nextOrder,
        })
        .select('id')
        .single();

      if (error) {
        setError(databaseError(error));
        return;
      }

      if (!data) {
        setError('Die Webseite konnte nicht erstellt werden.');
        return;
      }

      setMessage(
        `Die Webseite "${cleanTitle}" wurde erfolgreich als Entwurf erstellt.`
      );

      setTitle('');
      setSlug('');
      setManualSlug(false);
      setSearch('');
      setFilter('all');

      await loadPages();
    } catch {
      setError(
        'Beim Erstellen ist ein Verbindungsfehler aufgetreten.'
      );
    } finally {
      setBusy(false);
    }
  }

  function updateLocal(
    id: string,
    key: 'title' | 'seo_title' | 'seo_description',
    value: string
  ) {
    setPages((previous) =>
      previous.map((page) =>
        page.id === id
          ? { ...page, [key]: value }
          : page
      )
    );

    setMessage('');
  }

  async function savePage(page: CmsPage) {
    if (busy) return;

    setError('');
    setMessage('');

    if (!page.title.trim()) {
      setError('Der Seitentitel darf nicht leer sein.');
      return;
    }

    setBusy(true);

    try {
      const { error } = await supabase
        .from('cms_pages')
        .update({
          title: page.title.trim(),
          seo_title: page.seo_title || '',
          seo_description: page.seo_description || '',
        })
        .eq('id', page.id)
        .select('id')
        .single();

      if (error) {
        setError(databaseError(error));
        return;
      }

      setMessage(
        `Die Änderungen für "${page.title}" wurden gespeichert.`
      );

      setPages((previous) =>
        previous.map((item) =>
          item.id === page.id
            ? { ...item, title: page.title.trim() }
            : item
        )
      );
    } catch {
      setError('Speichern fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(
    page: CmsPage,
    status: 'draft' | 'archived'
  ) {
    if (busy) return;

    if (page.status === 'published') {
      setError(
        'Veröffentlichte Seiten müssen zuerst über die Veröffentlichungsverwaltung deaktiviert werden.'
      );
      return;
    }

    if (
      status === 'archived' &&
      !window.confirm(
        `Möchtest du "${page.title}" archivieren?`
      )
    ) {
      return;
    }

    setError('');
    setMessage('');
    setBusy(true);

    try {
      const { error } = await supabase
        .from('cms_pages')
        .update({ status })
        .eq('id', page.id)
        .select('id')
        .single();

      if (error) {
        setError(databaseError(error));
        return;
      }

      setPages((previous) =>
        previous.map((item) =>
          item.id === page.id
            ? { ...item, status }
            : item
        )
      );

      setMessage(
        status === 'archived'
          ? 'Webseite wurde archiviert.'
          : 'Webseite wurde als Entwurf wiederhergestellt.'
      );
    } catch {
      setError('Der Status konnte nicht geändert werden.');
    } finally {
      setBusy(false);
    }
  }

  const filteredPages = scopedPages.filter((page) => {
    const matchesSearch =
      page.title
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      page.slug
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesFilter =
      filter === 'all' || page.status === filter;

    return matchesSearch && matchesFilter;
  });

  const duplicateSlug = pages.some(
    (page) => page.slug === createSlug(slug)
  );

  if (loading) {
    return (
      <p
        style={{
          textAlign: 'center',
          padding: '40px',
        }}
      >
        Webseitenverwaltung wird geladen ...
      </p>
    );
  }

  if (!allowed) {
    return (
      <section style={{ padding: '30px' }}>
        <p>{error || 'Kein Zugriff.'}</p>

        <Link href="/admin">
          Zurück zur Administration
        </Link>
      </section>
    );
  }

  return (
    <section
      style={{
        maxWidth: '1200px',
        margin: '30px auto',
        padding: '20px',
        color: '#293C20',
      }}
    >
      <Link href="/admin/webseitenverwaltung">← Zurück zur Webseitenverwaltung</Link>

      <h1>{faqOnly ? 'FAQ-Seiteneinstellungen' : 'Seiten & Inhalte'}</h1>
      {compassSlug && <p>Öffne die gewünschte Seite, um den Kompass-Verweis einzufügen.</p>}



      {message && (
        <div
          role="status"
          style={{
            padding: '16px',
            background: '#E5E9D8',
            border: '1px solid #B6C0A1',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          ✓ {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: '16px',
            background: '#FCE8E8',
            color: '#A33B3B',
            borderRadius: '12px',
            marginBottom: '20px',
            overflowWrap: 'anywhere',
          }}
        >
          {error}
        </div>
      )}

      {/* Übersicht */}

      {!faqOnly && <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '15px',
          marginBottom: '25px',
        }}
      >
        {[
          {
            label: 'Webseiten',
            value: scopedPages.length,
          },
          {
            label: 'Entwürfe',
            value: scopedPages.filter(
              (page) => page.status === 'draft'
            ).length,
          },
          {
            label: 'Veröffentlicht',
            value: scopedPages.filter(
              (page) => page.status === 'published'
            ).length,
          },
          {
            label: 'Archiviert',
            value: scopedPages.filter(
              (page) => page.status === 'archived'
            ).length,
          },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              ...cardStyle,
              textAlign: 'center',
              marginBottom: 0,
            }}
          >
            <strong style={{ fontSize: '30px' }}>
              {item.value}
            </strong>

            <p>{item.label}</p>
          </div>
        ))}
      </div>}

      {/* Neue Webseite */}

      {(!faqOnly || scopedPages.length === 0) && <div style={cardStyle}>
        <h2>{faqOnly ? 'FAQ-Seite erstellen' : 'Neue Webseite erstellen'}</h2>
        <form onSubmit={addPage}>
          <label htmlFor="new-title">
            Seitentitel
          </label>

          <input
            id="new-title"
            value={title}
            onChange={(e) =>
              changeTitle(e.target.value)
            }
            placeholder="Zum Beispiel: Meditationen"
            style={inputStyle}
            required
            disabled={busy}
            maxLength={150}
          />

          <label htmlFor="new-slug">
            Internetadresse
          </label>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              border: '1px solid #B6C0A1',
              borderRadius: '10px',
              padding: '12px',
              marginBottom: '10px',
              background: '#F6F4E7',
            }}
          >
            <span
              style={{
                color: '#536B32',
                fontSize: '13px',
              }}
            >
              {domain}/
            </span>

            <input
              id="new-slug"
              value={slug}
              onChange={(e) => {
                setManualSlug(true);
                setSlug(e.target.value);
              }}
              onBlur={() =>
                setSlug(createSlug(slug))
              }
              placeholder="seitenname"
              readOnly={faqOnly}
              disabled={busy}
              maxLength={150}
              style={{
                flex: 1,
                minWidth: '120px',
                border: 'none',
                padding: '10px',
                background: '#FFFFFF',
                borderRadius: '8px',
              }}
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setManualSlug(false);
              setSlug(createSlug(title));
            }}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#536B32',
              cursor: 'pointer',
              textDecoration: 'underline',
              marginBottom: '15px',
            }}
          >
            URL automatisch erstellen
          </button>

          {duplicateSlug && (
            <p style={{ color: '#A33B3B' }}>
              Dieser Seitenname existiert bereits.
            </p>
          )}

          <div
            style={{
              padding: '15px',
              background: '#E5E9D8',
              borderRadius: '12px',
              marginBottom: '20px',
              overflowWrap: 'anywhere',
            }}
          >
            <small>
              Zukünftige Internetadresse:
            </small>

            <p>
              {domain}/{createSlug(slug)}
            </p>
          </div>

          <button
            type="submit"
            className="btn"
            disabled={
              busy ||
              !title.trim() ||
              !createSlug(slug) ||
              duplicateSlug
            }
          >
            {busy
              ? 'Bitte warten ...'
              : '+ Webseite erstellen'}
          </button>
        </form>
      </div>}

      {/* Suche und Filter */}

      {!faqOnly && <><h2>Bestehende Webseiten</h2>

      <div style={cardStyle}>
        <input
          value={search}
          onChange={(e) =>
            setSearch(e.target.value)
          }
          placeholder="Webseite suchen ..."
          aria-label="Webseite suchen"
          style={inputStyle}
        />

        <select
          value={filter}
          onChange={(e) =>
            setFilter(e.target.value)
          }
          aria-label="Webseitenstatus filtern"
          style={inputStyle}
        >
          <option value="all">
            Alle Webseiten
          </option>

          <option value="draft">
            Entwürfe
          </option>

          <option value="published">
            Veröffentlicht
          </option>

          <option value="archived">
            Archiviert
          </option>
        </select>

        <small>
          {filteredPages.length} Webseiten gefunden
        </small>
      </div></>}

      {/* Webseitenkarten */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: '20px',
        }}
      >
        {filteredPages.map((page) => (
          <article
            key={page.id}
            style={cardStyle}
          >
            <h3>{page.title}</h3>

            <p
              style={{
                color: '#536B32',
                fontSize: '13px',
                overflowWrap: 'anywhere',
              }}
            >
              {domain}
              {page.slug === '/'
                ? '/'
                : `/${page.slug}`}
            </p>

            <span
              style={{
                display: 'inline-block',
                padding: '7px 15px',
                borderRadius: '20px',
                background:
                  page.status === 'published'
                    ? '#DCEBD5'
                    : page.status === 'archived'
                    ? '#EEEEEE'
                    : '#F6F0D9',
                fontSize: '12px',
                marginBottom: '20px',
              }}
            >
              {page.status === 'published'
                ? '✓ Veröffentlicht'
                : page.status === 'archived'
                ? 'Archiviert'
                : 'Entwurf'}
            </span>

            {/* Inhaltseditor öffnen */}

            {page.status !== 'archived' && (
              <Link
                href={faqOnly ? '/admin/webseitenverwaltung/faq' : {
                  pathname: `/admin/webseiten/${page.id}`, query: compassSlug ? { kompass: compassSlug } : undefined,
                }}
                className="btn"
                style={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  textAlign: 'center',
                  marginBottom: '25px',
                  padding: '15px',
                  textDecoration: 'none',
                }}
              >
                {faqOnly ? 'FAQ-Seite bearbeiten' : '✏️ Inhalte bearbeiten'}
              </Link>
            )}

            <label htmlFor={`title-${page.id}`}>
              Seitentitel
            </label>

            <input
              id={`title-${page.id}`}
              value={page.title}
              onChange={(e) =>
                updateLocal(
                  page.id,
                  'title',
                  e.target.value
                )
              }
              style={inputStyle}
              disabled={busy}
              maxLength={150}
            />

            <label htmlFor={`seo-${page.id}`}>
              SEO-Titel
            </label>

            <input
              id={`seo-${page.id}`}
              value={page.seo_title || ''}
              onChange={(e) =>
                updateLocal(
                  page.id,
                  'seo_title',
                  e.target.value
                )
              }
              maxLength={70}
              style={inputStyle}
              disabled={busy}
            />

            <p
              style={{
                fontSize: '11px',
                marginTop: '-10px',
              }}
            >
              {(page.seo_title || '').length}/70 Zeichen
            </p>

            <label htmlFor={`description-${page.id}`}>
              SEO-Beschreibung
            </label>

            <textarea
              id={`description-${page.id}`}
              value={page.seo_description || ''}
              onChange={(e) =>
                updateLocal(
                  page.id,
                  'seo_description',
                  e.target.value
                )
              }
              rows={4}
              maxLength={170}
              style={inputStyle}
              disabled={busy}
            />

            <p
              style={{
                fontSize: '11px',
                marginTop: '-10px',
              }}
            >
              {(page.seo_description || '').length}/170 Zeichen
            </p>

            {/* Aktionen */}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '15px',
                marginTop: '20px',
              }}
            >
              <button
                type="button"
                className="btn"
                onClick={() => savePage(page)}
                disabled={busy}
              >
                💾 Speichern
              </button>

              {page.status !== 'published' && (
                <button
                  type="button"
                  onClick={() =>
                    changeStatus(
                      page,
                      page.status === 'archived'
                        ? 'draft'
                        : 'archived'
                    )
                  }
                  disabled={busy}
                  style={{
                    border: '1px solid #98603C',
                    color: '#98603C',
                    background: 'transparent',
                    borderRadius: '25px',
                    padding: '12px 18px',
                    cursor: 'pointer',
                  }}
                >
                  {page.status === 'archived'
                    ? 'Wiederherstellen'
                    : 'Archivieren'}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {!faqOnly && filteredPages.length === 0 && (
        <div style={cardStyle}>
          Keine passenden Webseiten gefunden.
        </div>
      )}

      <p
        style={{
          textAlign: 'center',
          marginTop: '30px',
          color: '#536B32',
          fontSize: '12px',
        }}
      >
        RUNA NATURA · Zurück zu dir.
      </p>
    </section>
  );
}
