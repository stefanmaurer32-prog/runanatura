
'use client';

import { faqQuestionsForReference, publishedFaqQuestions } from '../../../../lib/cms-faq-catalog';
import faqStarters from '../../../../lib/cms-faq-starters.json';
import CmsFaqPicker from '../../../../components/CmsFaqPicker';
import CmsFaq from '../../../../components/CmsFaq';
import { compassAlignments, isCompassLink, readCompassAlignment } from '../../../../lib/compass-alignment';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createWebsiteLinkReview, directWebsiteRedirectUrl, type WebsiteRedirectDestination } from '../../../../lib/website-link-review';
import { loadFaqEmailUsage, loadFaqPageUsage, type FaqEmailUsage, type FaqPageUsage } from './faq-usage-actions';
import { loadCmsRedirectOptions } from './redirect-actions';
import { createClient } from '../../../../lib/supabase/client';

type Section = {
  id: string;
  page_id: string;
  section_key: string;
  section_type: string;
  title: string | null;
  subtitle: string | null;
  content: string | null;
  image_url: string | null;
  button_text: string | null;
  button_url: string | null;
  settings?: Record<string, unknown> | null;
  sort_order: number;
  visible: boolean;
};

type Page = {
  id: string;
  title: string;
  slug: string;
  status: string;
  published_at: string | null;
};

type Revision = { id: string; version_number: number; description: string | null; created_at: string; snapshot: { sections?: Section[]; title?: string }; created_by: string | null };

type Media = {
  id: string;
  file_name: string;
  file_url: string;
  title: string | null;
};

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
  marginBottom: '25px',
};

const smallButton = {
  border: '1px solid #B6C0A1',
  borderRadius: '20px',
  background: '#FFFFFF',
  color: '#293C20',
  padding: '10px 16px',
  cursor: 'pointer',
};

const sectionTypes = [
  { value: 'text', label: 'Textbereich' },
  { value: 'hero', label: 'Titelbereich' },
  { value: 'image', label: 'Bildbereich' },
  { value: 'image-text', label: 'Bild und Text' },
  { value: 'quote', label: 'Zitat' },
  { value: 'faq-reference', label: 'Fragen aus zentraler FAQ' },
  { value: 'faq', label: 'FAQ-Frage mit Antwort' },
  { value: 'cta', label: 'Handlungsaufforderung' },
];

export default function ContentEditor({ pageId, compassOptions, preferredCompassHref }: {
  pageId: string;
  compassOptions?: { href: string; title: string }[] | null;
  preferredCompassHref?: string;
}) {

  const [supabase] = useState(() => createClient());

  const [faqEmailUsage, setFaqEmailUsage] = useState<FaqEmailUsage[] | null>(null);
  const [faqUsage, setFaqUsage] = useState<FaqPageUsage[] | null>(null);
  const [faqUsageStatus, setFaqUsageStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [faqCatalog, setFaqCatalog] = useState<ReturnType<typeof publishedFaqQuestions>>([]);
  const publishedFaqIds = faqCatalog.map(item => item.id);
  const [faqLinkMessage, setFaqLinkMessage] = useState('');
  const [page, setPage] = useState<Page | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [redirects, setRedirects] = useState<WebsiteRedirectDestination[]>([]);

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [newType, setNewType] = useState('text');
  const [compassHref, setCompassHref] = useState<string>();
  const selectedCompass = compassOptions?.find(option => option.href === (compassHref ?? preferredCompassHref)) ?? compassOptions?.[0];
  const [ready, setReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<Revision[]>([]);

  const [selectedRevision, setSelectedRevision] = useState<string | null>(null);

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

        const { data: role } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

        if (
          !role ||
          !['admin', 'superadmin'].includes(role.role)
        ) {
          window.location.replace('/admin');
          return;
        }

        setAllowed(true);

        const { data: pageData, error: pageError } =
          await supabase
            .from('cms_pages')
            .select('id, title, slug, status, published_at')
            .eq('id', pageId)
            .single();

        if (pageError || !pageData) {
          setError('Webseite wurde nicht gefunden.');
          return;
        }

        setPage(pageData);

        const { data: sectionData, error: sectionError } =
          await supabase
            .from('cms_sections')
            .select('*')
            .eq('page_id', pageId)
            .order('sort_order', { ascending: true });

        if (sectionError) {
          setError(sectionError.message);
          return;
        }

        setSections(sectionData || []);
        setReady(true);

        const { data: mediaData, error: mediaError } =
          await supabase
            .from('cms_media')
            .select('id, file_name, file_url, title')
            .eq('folder', 'cms-media')
            .like('file_type', 'image/%')
            .not('file_url', 'is', null)
            .order('file_name');

        if (mediaError) {
          setError(
            'Medienbibliothek konnte nicht geladen werden.'
          );
        } else {
          setMedia(mediaData || []);
        }
      } catch {
        setError('Verbindung fehlgeschlagen.');
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [supabase, pageId]);

  useEffect(() => {
    setFaqCatalog([]);
    setFaqLinkMessage('');
    if (!allowed || !page || page.status === 'archived') return;

    let active = true;
    void supabase.from('cms_published_pages').select('snapshot').eq('slug', 'faq').maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setFaqLinkMessage('Die veröffentlichten FAQ-Links konnten nicht geprüft werden.');
          return;
        }
        setFaqCatalog(publishedFaqQuestions(data?.snapshot?.sections));
      });

    return () => { active = false; };
  }, [allowed, page?.id, page?.slug, page?.status, page?.published_at, supabase]);

  async function refreshFaqUsage() {
    setFaqUsageStatus('loading');
    try {
      const [pages, emails] = await Promise.allSettled([loadFaqPageUsage(), loadFaqEmailUsage()]);
      const pageUsage = pages.status === 'fulfilled' ? pages.value : null;
      const emailUsage = emails.status === 'fulfilled' ? emails.value : null;
      setFaqUsage(pageUsage);
      setFaqEmailUsage(emailUsage);
      setFaqUsageStatus(pageUsage || emailUsage ? 'idle' : 'error');
    } catch {
      setFaqUsage(null);
      setFaqEmailUsage(null);
      setFaqUsageStatus('error');
    }
  }

  async function copyFaqLink(path: string) {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setFaqLinkMessage('Direktlink kopiert.');
    } catch {
      setFaqLinkMessage('Kopieren war nicht möglich. Öffne den Direktlink und kopiere die Adresse im Browser.');
    }
  }


  useEffect(() => {
    if (!allowed) return;
    let current = true;
    loadCmsRedirectOptions().then(result => {
      if (current && result) setRedirects(result);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [allowed]);

  useEffect(() => {
    if (!ready || !window.location.hash.startsWith('#abschnitt-')) return;
    const hash = window.location.hash.slice(1);
    try {
      document.getElementById(decodeURIComponent(hash))?.scrollIntoView();
    } catch {
      // Ignore a malformed fragment.
    }
  }, [pageId, ready]);

  useEffect(() => {
    function warnUnsaved(event: BeforeUnloadEvent) {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    }

    window.addEventListener('beforeunload', warnUnsaved);

    return () => {
      window.removeEventListener(
        'beforeunload',
        warnUnsaved
      );
    };
  }, [dirty]);

  function updateSection(
    id: string,
    changes: Partial<Section>
  ) {
    setSections((previous) =>
      previous.map((section) =>
        section.id === id
          ? { ...section, ...changes }
          : section
      )
    );

    setDirty(true);
    setMessage('');
  }

  function addSection(preset?: Pick<Section, 'section_type' | 'title' | 'button_text' | 'button_url'>) {
    const id = crypto.randomUUID();

    const newSection: Section = {
      id,
      page_id: pageId,
      section_key: `section-${id}`,
      section_type: newType,
      title: '',
      subtitle: '',
      content: '',
      image_url: '',
      button_text: '',
      button_url: '',
      sort_order: sections.length + 1,
      visible: true,
      ...preset,
    };

    setSections((previous) => [
      ...previous,
      newSection,
    ]);

    setDirty(true);
    setMessage('');
  }

  const missingFaqStarters = page?.slug === 'faq'
    ? faqStarters.filter(starter => !sections.some(section => section.section_key === starter.key))
    : [];

  function addFaqStarters() {
    if (busy || !ready || missingFaqStarters.length === 0) return;

    setSections(previous => {
      const existing = new Set(previous.map(section => section.section_key));
      const additions = missingFaqStarters.filter(starter => !existing.has(starter.key));
      return [...previous, ...additions.map(({ key, ...starter }, index): Section => ({
        ...starter,
        id: crypto.randomUUID(),
        page_id: pageId,
        section_key: key,
        section_type: 'faq',
        subtitle: '',
        image_url: '',
        visible: true,
        sort_order: previous.length + index + 1,
      }))];
    });
    setDirty(true);
    setMessage('');
  }

  function moveSection(
    index: number,
    direction: number
  ) {
    const target = index + direction;

    if (target < 0 || target >= sections.length) {
      return;
    }

    setSections((previous) => {
      const updated = [...previous];

      [updated[index], updated[target]] = [
        updated[target],
        updated[index],
      ];

      return updated.map((section, position) => ({
        ...section,
        sort_order: position + 1,
      }));
    });

    setDirty(true);
  }

  function validButtonUrl(value: string) {
    if (!value) return true;
    if (/[\s\x00-\x1f\x7f]/.test(value) || value.includes('\\')) return false;

    if (value.startsWith('/') && !value.startsWith('//')) {
      return !value.includes('\\');
    }

    try {
      const url = new URL(value);
      return url.protocol === 'https:' ||
        url.protocol === 'http:';
    } catch {
      return false;
    }
  }

  async function saveSections() {
    if (busy || !ready) return;

    setError('');
    setMessage('');

    for (const section of sections) {
      if (!validButtonUrl(section.button_url || '')) {
        setError(
          'Bitte verwende gültige interne Links oder https-Adressen.'
        );
        return;
      }
    }

    setBusy(true);

    try {
      const payload = sections.map((section, index) => ({
        ...section,
        sort_order: index + 1,
      }));

      if (payload.length > 0) {
        const { error } = await supabase
          .from('cms_sections')
          .upsert(payload, {
            onConflict: 'id',
          });

        if (error) {
          setError(
            'Speichern fehlgeschlagen: ' + error.message
          );
          return;
        }
      }

      setSections(payload);
      setDirty(false);
      setMessage('Entwurf erfolgreich gespeichert.');
    } catch {
      setError('Beim Speichern ist ein Fehler aufgetreten.');
    } finally {
      setBusy(false);
    }
  }

  async function removeSection(section: Section) {
    if (busy || !ready) return;

    if (
      !window.confirm(
        'Diesen Inhaltsbereich sofort aus dem Entwurf löschen? Die veröffentlichte Version bleibt unverändert.'
      )
    ) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const { error } = await supabase
        .from('cms_sections')
        .delete()
        .eq('id', section.id)
        .eq('page_id', pageId);

      if (error) {
        setError(error.message);
        return;
      }

      setSections((previous) =>
        previous.filter(
          (item) => item.id !== section.id
        )
      );

      setMessage('Inhaltsbereich entfernt.');
    } catch {
      setError('Löschen fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory() {
    const { data, error: historyError } = await supabase
      .from('cms_revisions')
      .select('id, version_number, description, created_at, snapshot, created_by')
      .eq('page_id', pageId)
      .order('version_number', { ascending: false });
    if (historyError) throw new Error(historyError.message);
    setRevisions(data || []);
  }

  async function toggleHistory() {
    if (busy || !ready) return;
    if (historyOpen) { setHistoryOpen(false); return; }
    setBusy(true);
    setError('');
    try {
      await loadHistory();
      setHistoryOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Versionsverlauf konnte nicht geladen werden.');
    } finally { setBusy(false); }
  }

  async function restoreRevision(revision: Revision) {
    if (busy || dirty || !ready || !page || page.status === 'archived') return;
    if (!window.confirm(`Version ${revision.version_number} als Entwurf wiederherstellen? Der bisherige Entwurf wird ersetzt. Die öffentliche Webseite bleibt unverändert.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: restoreError } = await supabase.rpc('cms_restore_revision', {
        p_page_id: pageId, p_version_number: revision.version_number,
      });
      if (restoreError) throw new Error(restoreError.message);
      setReady(false);
      const [pageResult, sectionResult] = await Promise.all([
        supabase.from('cms_pages').select('id, title, slug, status, published_at').eq('id', pageId).single(),
        supabase.from('cms_sections').select('*').eq('page_id', pageId).order('sort_order'),
      ]);
      if (pageResult.error || sectionResult.error || !pageResult.data) {
        setError('Version wiederhergestellt. Bitte Editor neu laden, bevor du weiterarbeitest.');
        return;
      }
      setPage(pageResult.data);
      setSections(sectionResult.data || []);
      setDirty(false);
      setReady(true);
      setPreview(false);
      setSelectedRevision(null);
      setMessage(`Version ${revision.version_number} als Entwurf wiederhergestellt. Noch nicht veröffentlicht.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wiederherstellung fehlgeschlagen.');
    } finally { setBusy(false); }
  }

  async function publishPage() {
    if (busy || !ready || !page || dirty || page.status === 'archived') return;
    if (!sections.some((section) => section.visible)) {
      setError('Mindestens ein sichtbarer Inhaltsbereich ist erforderlich.');
      return;
    }
    if (!window.confirm('Gespeicherten Entwurf jetzt veröffentlichen?')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data: version, error: publishError } = await supabase.rpc(
        'cms_publish_page', { p_page_id: pageId }
      );
      if (publishError) throw new Error(publishError.message);
      setPage((previous) => previous ? { ...previous, status: 'published' } : previous);
      setMessage(`Version ${version} erfolgreich freigegeben.`);
      const { data: updated, error: refreshError } = await supabase
        .from('cms_pages').select('id, title, slug, status, published_at')
        .eq('id', pageId).single();
      if (refreshError || !updated) {
        setError('Veröffentlicht, aber Status konnte nicht aktualisiert werden. Bitte Seite neu laden.');
      } else { setPage(updated); }
      if (historyOpen) {
        try { await loadHistory(); }
        catch { setError('Veröffentlicht, aber Versionsverlauf konnte nicht aktualisiert werden.'); }
      }
    } catch (e) {
      setError('Veröffentlichung konnte nicht bestätigt werden: ' + (e instanceof Error ? e.message : 'Unbekannter Fehler'));
    } finally { setBusy(false); }
  }

  if (loading) {
    return (
      <p style={{ padding: '40px', textAlign: 'center' }}>
        Inhaltseditor wird geladen ...
      </p>
    );
  }

  if (!allowed || !page || !ready) {
    return (
      <section style={{ padding: '30px' }}>
        <p>{error || 'Kein Zugriff.'}</p>

        <Link href="/admin/webseiten">
          Zurück zur Webseitenverwaltung
        </Link>
      </section>
    );
  }

  const reviewRedirect = createWebsiteLinkReview([], [], redirects);

  function renderDirectLink(section: Section) {
    const link = section.button_url || '';
    const target = reviewRedirect(link)?.redirectTo;
    const replacement = directWebsiteRedirectUrl(link, target);
    if (!replacement) return null;
    return <div>
      <p>Weiterleitung auf {target}. Das direkte Ziel ist {replacement}.</p>
      <button type="button" style={smallButton} onClick={() => updateSection(section.id, { button_url: replacement })}>
        Direktes Ziel übernehmen
      </button>
    </div>;
  }

  return (
    <section
      style={{
        maxWidth: '1100px',
        margin: '30px auto',
        padding: '20px',
        color: '#293C20',
      }}
    >
      <Link
        href={page.slug === 'faq' ? '/admin/webseitenverwaltung' : '/admin/webseiten'}
        onClick={(event) => {
          if (
            dirty &&
            !window.confirm(
              'Ungespeicherte Änderungen verwerfen?'
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        {page.slug === 'faq' ? '← Zurück zur Webseitenverwaltung' : '← Zurück zu Seiten & Inhalte'}
      </Link>

      <h1>🌿 {page.title} bearbeiten</h1>
      {page.slug === 'faq' && <Link href="/admin/webseitenverwaltung/faq/einstellungen"
        onClick={event => {
          if (dirty && !window.confirm('Ungespeicherte Änderungen verwerfen?')) event.preventDefault();
        }}>FAQ-Seiteneinstellungen</Link>}

      <p>
        Erstelle und gestalte die Inhalte deiner Webseite.
      </p>

      <p style={{ color: '#536B32' }}>
        {page.slug === '/' ? '/' : `/${page.slug}`}
      </p>

      <div style={cardStyle}>
        <strong>Status: {page.status === 'published' ? 'Veröffentlicht' : page.status === 'archived' ? 'Archiviert' : 'Entwurf'}</strong>
        <p>Letzte Veröffentlichung: {page.published_at ? new Date(page.published_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' }) : 'Noch nicht veröffentlicht'}</p>
        <p>Gespeicherte Änderungen werden erst durch eine erneute Freigabe veröffentlicht.</p>
      </div>

      {message && (
        <div
          role="status"
          style={{
            background: '#E5E9D8',
            padding: '15px',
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
            background: '#FCE8E8',
            color: '#A33B3B',
            padding: '15px',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '15px',
          marginBottom: '25px',
        }}
      >
        <button
          className="btn"
          onClick={saveSections}
          disabled={busy}
        >
          {busy ? 'Bitte warten ...' : '💾 Entwurf speichern'}
        </button>

        <button
          style={smallButton}
          onClick={() => setPreview(!preview)}
          disabled={busy}
        >
          {preview
            ? '✏️ Zurück zum Editor'
            : '👁 Vorschau'}
        </button>

        <button className="btn" type="button" onClick={publishPage}
          disabled={busy || !ready || dirty || page.status === 'archived'}>
          🌐 Webseite veröffentlichen
        </button>
        <button style={smallButton} type="button" onClick={toggleHistory} disabled={busy}>
          {historyOpen ? 'Versionsverlauf schliessen' : '🕘 Versionsverlauf'}
        </button>

        {dirty && (
          <p style={{ color: '#98603C' }}>
            Ungespeicherte Änderungen
          </p>
        )}
      </div>

      {historyOpen && (
        <div style={cardStyle}>
          <h2>Versionsverlauf</h2>
          {revisions.length === 0 && <p>Noch keine Veröffentlichungen vorhanden.</p>}
          {revisions.map((revision) => (
            <article key={revision.id} style={{ borderBottom: '1px solid #E5E9D8', padding: '12px 0' }}>
              <strong>Version {revision.version_number}</strong>
              <p>{new Date(revision.created_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' })}</p>
              <p>{revision.description}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                <button type="button" style={smallButton} disabled={busy} onClick={() => setSelectedRevision(selectedRevision === revision.id ? null : revision.id)}>
                  {selectedRevision === revision.id ? 'Vorschau schliessen' : 'Ansehen'}
                </button>
                <button type="button" className="btn" disabled={busy || dirty || !ready || page.status === 'archived'} onClick={() => restoreRevision(revision)}>
                  Als Entwurf wiederherstellen
                </button>
              </div>
              {dirty && <p>Bitte zuerst den aktuellen Entwurf speichern.</p>}
              {selectedRevision === revision.id && (
                <div style={{ ...cardStyle, marginTop: '15px' }}>
                  <p>Historische Inhaltsvorschau – Version {revision.version_number}</p>
                  <h2>{revision.snapshot?.title}</h2>
                  {(revision.snapshot?.sections || []).map((section, index) => (
                    <div key={index} style={{ padding: '15px 0', borderBottom: '1px solid #E5E9D8' }}>
                      <h3>{section.title}</h3>
                      <p>{section.subtitle}</p>
                      {section.image_url && /^(\/(?!\/)|https?:\/\/)/i.test(section.image_url) && <img src={section.image_url} alt={section.title || ''} style={{ maxWidth: '100%', maxHeight: '300px', objectFit: 'contain' }} />}
                      <p style={{ whiteSpace: 'pre-wrap' }}>{section.content}</p>
                      {section.button_text && <p>{section.button_text} · {section.button_url}</p>}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {page.slug === 'faq' && <>
        <p role="status">{faqLinkMessage}</p>
        <button type="button" style={smallButton} onClick={refreshFaqUsage} disabled={faqUsageStatus === 'loading'}>
          {faqUsageStatus === 'loading' ? 'Verwendung wird geprüft …' : faqUsage || faqEmailUsage ? 'Verwendung aktualisieren' : 'Verwendung prüfen'}
        </button>
        {faqUsageStatus === 'error' && <p role="alert">Die Verwendung konnte nicht geprüft werden.</p>}
        {(faqUsage || faqEmailUsage) && <p role="status">
          {faqUsage && faqEmailUsage ? 'CMS-Seiten und E-Mail-Vorlagen geprüft.'
            : faqUsage ? 'CMS-Seiten geprüft. E-Mail-Vorlagen konnten nicht geprüft werden.'
            : 'E-Mail-Vorlagen geprüft. CMS-Seiten konnten nicht geprüft werden.'}
        </p>}
      </>}

      {preview ? (
        <div style={cardStyle}>
          <p style={{ color: '#98603C' }}>
            Interne Vorschau – nicht veröffentlicht
          </p>

          {sections
            .filter((section) => section.visible)
            .map((section) => section.section_type === 'faq-reference' ? (() => {
              const questions = faqQuestionsForReference(faqCatalog, section.content);
              return questions.length ? <div key={section.id}>
                {questions.map(question => <CmsFaq key={question.id} question={question.title} answer={question.content} />)}
              </div> : <p key={section.id}>Keine veröffentlichte FAQ-Frage ausgewählt.</p>;
            })() : section.section_type === 'faq' ? (
              <CmsFaq key={section.id} question={section.title} answer={section.content}>
                {section.button_text && section.button_url && (
                  <button className="btn" type="button" disabled>{section.button_text}</button>
                )}
              </CmsFaq>
            ) : (
              <article
                key={section.id}
                style={{
                  padding: '25px 0',
                  textAlign: isCompassLink(section.button_url) ? readCompassAlignment(section.settings?.compassAlignment) : undefined,
                  borderBottom: '1px solid #E5E9D8',
                }}
              >
                {section.title && (
                  <h2>{section.title}</h2>
                )}

                {section.subtitle && (
                  <h3>{section.subtitle}</h3>
                )}

                {section.image_url && (
                  <img
                    src={section.image_url}
                    alt={section.title || ''}
                    style={{
                      maxWidth: '100%',
                      maxHeight: '450px',
                      objectFit: 'contain',
                      borderRadius: '20px',
                    }}
                  />
                )}

                {section.content && (
                  <p
                    style={{
                      whiteSpace: 'pre-wrap',
                      lineHeight: 1.9,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {section.content}
                  </p>
                )}

                {section.button_text && (
                  <button
                    className="btn"
                    type="button"
                    disabled
                  >
                    {section.button_text}
                  </button>
                )}
              </article>
            ))}
        </div>
      ) : (
        <>
          {sections.length === 0 && (
            <div style={cardStyle}>
              <h2>Noch keine Inhalte vorhanden</h2>

              <p>
                Füge deinen ersten Inhaltsbereich hinzu.
                Bestehende öffentliche Inhalte wurden
                noch nicht importiert.
              </p>
            </div>
          )}

          {sections.map((section, index) => (
            <fieldset
              key={section.id}
              id={`abschnitt-${section.id}`}
              disabled={busy}
              style={{
                ...cardStyle,
                minWidth: 0,
              }}
            >
              <legend>
                Inhaltsbereich {index + 1}
              </legend>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginBottom: '20px',
                }}
              >
                <button
                  style={smallButton}
                  disabled={index === 0}
                  onClick={() => moveSection(index, -1)}
                >
                  ↑ Nach oben
                </button>

                <button
                  style={smallButton}
                  disabled={index === sections.length - 1}
                  onClick={() => moveSection(index, 1)}
                >
                  ↓ Nach unten
                </button>

                <button
                  style={{
                    ...smallButton,
                    color: '#A33B3B',
                  }}
                  onClick={() => removeSection(section)}
                >
                  Löschen
                </button>
              </div>

              {page.slug === 'faq' && publishedFaqIds.includes(section.id) && (
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' }}>
                  <Link href={`/faq#frage-${encodeURIComponent(section.id)}`}>Veröffentlichte Frage öffnen</Link>
                  <button type="button" style={smallButton} onClick={() => copyFaqLink(`/faq#frage-${encodeURIComponent(section.id)}`)}>
                    Direktlink kopieren
                  </button>
                </div>
              )}

              {page.slug === 'faq' && section.section_type === 'faq' && faqUsage && (
                <details>
                  <summary>Verwendung auf veröffentlichten CMS-Seiten</summary>
                  {faqUsage.some(item => item.questionIds.includes(section.id)) ? <ul>
                    {faqUsage.filter(item => item.questionIds.includes(section.id)).map(item => (
                      <li key={item.path}><Link href={item.path}>{item.title}</Link></li>
                    ))}
                  </ul> : <p>Keine Referenz in einem veröffentlichten CMS-Abschnitt gefunden.</p>}
                </details>
              )}

              {page.slug === 'faq' && section.section_type === 'faq' && faqEmailUsage && (
                <details>
                  <summary>Verwendung in E-Mail-Vorlagen</summary>
                  {faqEmailUsage.some(item => item.questionIds.includes(section.id)) ? <ul>
                    {faqEmailUsage.filter(item => item.questionIds.includes(section.id)).map(item => (
                      <li key={`${item.path}-${item.version}`}><Link href={item.path}>{item.title}</Link>
                        {' · '}{item.version === 'released' ? 'Freigegebene Fassung' : 'Entwurf'}
                      </li>
                    ))}
                  </ul> : <p>Kein Link in einer aktiven E-Mail-Vorlage gefunden.</p>}
                </details>
              )}

              <label>Art des Inhaltsbereichs</label>

              <select
                value={section.section_type}
                onChange={event => {
                  const nextType = event.target.value;
                  const referenceChanged = (section.section_type === 'faq-reference') !== (nextType === 'faq-reference');
                  updateSection(section.id, {
                    section_type: nextType,
                    ...(referenceChanged ? { content: '' } : {}),
                  });
                }}
                style={inputStyle}
              >
                {sectionTypes.map((type) => (
                  <option
                    key={type.value}
                    value={type.value}
                  >
                    {type.label}
                  </option>
                ))}
              </select>

              <label>{section.section_type === 'faq' ? 'Frage' : 'Überschrift'}</label>

              <input
                value={section.title || ''}
                onChange={(e) =>
                  updateSection(section.id, {
                    title: e.target.value,
                  })
                }
                placeholder="Deine Überschrift"
                style={inputStyle}
              />

              <label htmlFor={`subtitle-${section.id}`}>
                {section.section_type === 'faq' && page?.slug === 'faq' ? 'Angebotspfad (optional)' : 'Untertitel'}
              </label>

              <input
                id={`subtitle-${section.id}`}
                value={section.subtitle || ''}
                onChange={(e) =>
                  updateSection(section.id, {
                    subtitle: e.target.value,
                  })
                }
                placeholder={section.section_type === 'faq' && page?.slug === 'faq'
                  ? '/angebote/dein-angebot' : 'Optionaler Untertitel'}
                style={inputStyle}
              />

              {section.section_type === 'faq-reference' ? (
                <CmsFaqPicker catalog={faqCatalog} value={section.content}
                  onChange={content => updateSection(section.id, { content })} />
              ) : <>
              <label>{section.section_type === 'faq' ? 'Antwort' : 'Seiteninhalt / Text'}</label>

              <textarea
                value={section.content || ''}
                onChange={(e) =>
                  updateSection(section.id, {
                    content: e.target.value,
                  })
                }
                placeholder="Schreibe hier deinen Text ..."
                rows={10}
                style={{
                  ...inputStyle,
                  fontSize: '15px',
                  lineHeight: 1.8,
                  resize: 'vertical',
                }}
              />

              </>}

              <label>Bild aus Medienbibliothek</label>

              <select
                value={section.image_url || ''}
                onChange={(e) =>
                  updateSection(section.id, {
                    image_url: e.target.value,
                  })
                }
                style={inputStyle}
              >
                <option value="">
                  Kein Bild ausgewählt
                </option>

                {section.image_url &&
                  !media.some(
                    (item) =>
                      item.file_url === section.image_url
                  ) && (
                    <option value={section.image_url}>
                      Bestehendes Bild
                    </option>
                  )}

                {media.map((item) => (
                  <option
                    key={item.id}
                    value={item.file_url}
                  >
                    {item.title || item.file_name}
                  </option>
                ))}
              </select>

              {section.image_url && (
                <img
                  src={section.image_url}
                  alt={section.title || 'Bildvorschau'}
                  style={{
                    width: '220px',
                    maxWidth: '100%',
                    maxHeight: '220px',
                    objectFit: 'contain',
                    borderRadius: '15px',
                    display: 'block',
                    marginBottom: '20px',
                  }}
                />
              )}

              <Link href="/admin/medien" target="_blank">
                + Neues Bild hochladen
              </Link>

              <div style={{ marginTop: '25px' }}>
                <label>Button-Beschriftung</label>

                <input
                  value={section.button_text || ''}
                  onChange={(e) =>
                    updateSection(section.id, {
                      button_text: e.target.value,
                    })
                  }
                  placeholder="Zum Beispiel: Mehr erfahren"
                  style={inputStyle}
                />

                <label htmlFor={`button-link-${section.id}`}>Button-Link</label>

                <input
                  id={`button-link-${section.id}`}
                  value={section.button_url || ''}
                  onChange={(e) =>
                    updateSection(section.id, {
                      button_url: e.target.value,
                    })
                  }
                  placeholder="/kontakt"
                  style={inputStyle}
                />
                {renderDirectLink(section)}
                {section.section_type === 'cta' && isCompassLink(section.button_url) && <label>
                  Ausrichtung des Kompass-Verweises
                  <select style={inputStyle} value={readCompassAlignment(section.settings?.compassAlignment) ?? ''}
                    onChange={event => updateSection(section.id, {
                      settings: { ...section.settings, compassAlignment: readCompassAlignment(event.target.value) ?? null },
                    })}>
                    <option value="">Seitendesign verwenden</option>
                    {Object.entries(compassAlignments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>}
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <input
                  type="checkbox"
                  checked={section.visible}
                  onChange={(e) =>
                    updateSection(section.id, {
                      visible: e.target.checked,
                    })
                  }
                />

                Inhaltsbereich sichtbar
              </label>
            </fieldset>
          ))}

          <div style={cardStyle}>
            <h2>Inhaltsbereich hinzufügen</h2>

            {missingFaqStarters.length > 0 && (
              <button className="btn" type="button" onClick={addFaqStarters} disabled={busy || !ready}>
                FAQ-Startfragen in den Entwurf übernehmen ({missingFaqStarters.length})
              </button>
            )}

            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              style={inputStyle}
              disabled={busy}
            >
              {sectionTypes.map((type) => (
                <option
                  key={type.value}
                  value={type.value}
                >
                  {type.label}
                </option>
              ))}
            </select>

            <button
              className="btn"
              onClick={() => addSection()}
              disabled={busy}
            >
              + Inhaltsbereich hinzufügen
            </button>
            {selectedCompass ? <>
              <label htmlFor="cms-compass">Öffentlichen Kompass auswählen</label>
              <select id="cms-compass" value={selectedCompass.href} style={inputStyle}
                disabled={busy} onChange={event => setCompassHref(event.target.value)}>
                {compassOptions?.map(option => <option key={option.href} value={option.href}>
                  {option.title} ({option.href})
                </option>)}
              </select>
              <button type="button" className="btn" disabled={busy || !ready} onClick={() => addSection({
                section_type: 'cta',
                title: selectedCompass.title,
                button_text: 'Kompass starten',
                button_url: selectedCompass.href,
              })}>
                + Kompass-Verweis hinzufügen
              </button>
            </> : compassOptions === null ? <p>Kompass-Auswahl konnte nicht geladen werden. Lade die Seite erneut.</p>
              : compassOptions && <p>Veröffentliche zuerst einen sichtbaren öffentlichen Kompass, um ihn hier auszuwählen.</p>}
            {preferredCompassHref && !compassHref && compassOptions?.length && !compassOptions.some(option => option.href === preferredCompassHref)
              ? <p>Der gewünschte Kompass ist derzeit nicht öffentlich verfügbar.</p> : null}
          </div>

          <button
            className="btn"
            onClick={saveSections}
            disabled={busy}
            style={{ width: '100%' }}
          >
            💾 Alle Inhalte speichern
          </button>
        </>
      )}

      <p
        style={{
          textAlign: 'center',
          color: '#536B32',
          marginTop: '30px',
          fontSize: '12px',
        }}
      >
        RUNA NATURA · Zurück zu dir.
      </p>
    </section>
  );
}
