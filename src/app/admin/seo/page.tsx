import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { cmsPageMetadata, cmsSeoFields, duplicateSeoGroups, readSeoKeyword, seoKeywordMatch, seoRecommendation } from '../../../lib/cms-page-seo';
import { readPublicSitemapPaths } from '../../../lib/public-sitemap';
import { publishedCmsPath, sitemapOrigin } from '../../../lib/site-sitemap';
import { getPublishedDesign } from '../../../lib/design';
import styles from '../admin-sections.module.css';
import { readPublicCmsRedirects } from '../../../lib/cms-redirects';
import { createWebsiteLinkReview, reviewPublishedCmsLinks } from '../../../lib/website-link-review';
import seoStyles from './seo.module.css';
import SeoTasksDownload from './SeoTasksDownload';

export const metadata: Metadata = { title: 'SEO | RUNA NATURA', robots: { index: false, follow: false } };

const previewWidths = [
  { key: 'schmal', label: 'Schmale Vorschau' },
  { key: 'breit', label: 'Breite Vorschau' }
] as const;

const filters = [
  { key: 'alle', label: 'Alle Seiten' },
  { key: 'offen', label: 'SEO-Felder offen' },
  { key: 'live-offen', label: 'Veröffentlichte SEO-Felder offen' },
  { key: 'abweichend', label: 'SEO-Entwurf weicht ab' },
  { key: 'doppelt', label: 'Doppelte veröffentlichte SEO-Felder' },
  { key: 'links', label: 'Interne CMS-Links prüfen' },
  { key: 'sitemap', label: 'Fehlt in der Sitemap' }
] as const;

export default async function SeoAdminPage({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[]; breite?: string | string[]; suchbegriff?: string | string[] }>;
}) {
  const { supabase } = await requireAdminSectionUser();
  const sitemap = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  const [{ ansicht, breite, suchbegriff }, draftResult, publishedResult, design, sitemapPaths, redirects] = await Promise.all([
    searchParams,
    supabase.from('cms_pages').select('id,title,slug,seo_title,seo_description')
      .neq('status', 'archived').order('sort_order').order('title'),
    supabase.from('cms_published_pages').select('slug,snapshot'),
    getPublishedDesign(),
    sitemap ? readPublicSitemapPaths() : null,
    readPublicCmsRedirects()
  ]);

  const linksAvailable = !publishedResult.error && redirects !== null;
  const sitemapPathSet = sitemapPaths === null ? null : new Set(sitemapPaths);
  const availableFilters = filters.filter(filter => publishedResult.error
    ? filter.key === 'alle' || filter.key === 'offen'
    : (filter.key !== 'links' || linksAvailable) && (filter.key !== 'sitemap' || sitemapPathSet !== null));
  const selected = availableFilters.find(filter => filter.key === ansicht)?.key ?? 'alle';
  const previewWidth = breite === 'breit' ? 'breit' : 'schmal';
  const keyword = readSeoKeyword(suchbegriff);
  function dashboardHref(filter: typeof selected, width: typeof previewWidth, search = keyword) {
    const query = new URLSearchParams();
    if (filter !== 'alle') query.set('ansicht', filter);
    if (width !== 'schmal') query.set('breite', width);
    if (search) query.set('suchbegriff', search);
    return query.size ? `/admin/seo?${query}` : '/admin/seo';
  }
  const duplicates = duplicateSeoGroups(publishedResult.data ?? []);
  const publishedBySlug = new Map((publishedResult.data ?? []).map(page => [page.slug, page.snapshot]));
  const reviewLink = createWebsiteLinkReview(
    [...publishedBySlug.keys()].map(slug => slug === '/' ? '/' : `/${slug}`), draftResult.data ?? [], redirects ?? []
  );
  const pages = (draftResult.data ?? []).map(page => {
    const draft = cmsSeoFields(page);
    const published = publishedBySlug.get(page.slug);
    const sitemapPath = page.slug === '/' ? '/' : publishedCmsPath(page.slug);
    const sitemapStatus = !publishedResult.error && publishedBySlug.has(page.slug) && sitemapPathSet
      ? sitemapPath ? (sitemapPathSet.has(sitemapPath) ? 'listed' : 'missing') : 'excluded'
      : null;
    const publicFields = cmsSeoFields(published);
    const duplicateTitle = duplicates.title.get(page.slug);
    const duplicateDescription = duplicates.description.get(page.slug);
    const missing = !draft.title || !draft.description;
    const publicMissing = Boolean(published) && (!publicFields.title || !publicFields.description);
    const differs = Boolean(published && (draft.title !== publicFields.title || draft.description !== publicFields.description));
    const keywordMatch = seoKeywordMatch(published, keyword);
    const linkIssues = linksAvailable ? reviewPublishedCmsLinks(published, reviewLink) : [];
    const task = seoRecommendation({ draftMissing: missing, publicMissing,
      duplicates: Boolean(duplicateTitle || duplicateDescription), differs, keywordMatch, linkIssues: linkIssues.length > 0 });
    return { page, draft, published, publicFields, duplicateTitle, duplicateDescription, keywordMatch, linkIssues,
      missing, publicMissing, differs, task, sitemapStatus };
  });
  const matches = {
    alle: () => true,
    offen: (row: typeof pages[number]) => row.missing,
    'live-offen': (row: typeof pages[number]) => row.publicMissing,
    abweichend: (row: typeof pages[number]) => row.differs,
    doppelt: (row: typeof pages[number]) => Boolean(row.duplicateTitle || row.duplicateDescription),
    links: (row: typeof pages[number]) => row.linkIssues.length > 0,
    sitemap: (row: typeof pages[number]) => row.sitemapStatus === 'missing'
  };
  const faq = pages.find(row => row.page.slug === 'faq')?.page.id;
  const editorHref = (id: string) => id === faq
    ? '/admin/webseitenverwaltung/faq' : `/admin/webseiten/${id}`;
  const seoHref = (id: string) => id === faq
    ? `/admin/webseitenverwaltung/faq/einstellungen#seo-${id}` : `/admin/webseiten#seo-${id}`;
  const visible = pages.filter(matches[selected]);
  const tasks = visible.flatMap(({ page, task }) => task ? [{
    id: page.id, title: page.title, path: page.slug === '/' ? '/' : `/${page.slug}`,
    priority: task.priority, label: task.label,
    href: task.action === 'review' ? editorHref(page.id) : seoHref(page.id)
  }] : []).sort((left, right) => left.priority - right.priority);

  return (
    <section className={styles.page}>
      <h1>SEO</h1>
      <Link href="/admin/seo/weiterleitungen">CMS-Weiterleitungen verwalten</Link>
      {sitemap ? <section className={styles.card} aria-labelledby="seo-sitemap">
        <h2 id="seo-sitemap">Sitemap</h2>
        <nav className={styles.weekLinks} aria-label="Dateien für Suchmaschinen">
          <Link href="/sitemap.xml">XML-Sitemap ansehen</Link>
          <Link href="/robots.txt">robots.txt ansehen</Link>
        </nav>
        {sitemapPathSet && !draftResult.error && !publishedResult.error && <p>
          Veröffentlichte CMS-Seiten mit fehlendem Sitemap-Eintrag: <Link href={dashboardHref('sitemap', previewWidth)}>{pages.filter(matches.sitemap).length}</Link>
        </p>}
        {sitemapPaths ? <details className={seoStyles.sitemapDetails}>
          <summary>Adressen in der Sitemap · {sitemapPaths.length}</summary>
          <ul>
            {sitemapPaths.map(path => {
              const address = new URL(path, sitemap).href;
              return <li key={path}><a href={address}>{address}</a></li>;
            })}
          </ul>
        </details> : <p role="alert">Die öffentlichen Sitemap-Einträge konnten nicht geladen werden.</p>}
      </section> : <p>Sitemap und robots.txt warten auf die Einstellung der öffentlichen Hauptdomain.</p>}
      {draftResult.error ? <p role="alert">Die SEO-Felder konnten nicht geladen werden.</p> : <>
        {publishedResult.error && <p role="alert">Die veröffentlichten Fassungen konnten nicht geprüft werden.</p>}
        {redirects === null && <p role="alert">Die aktiven Weiterleitungen konnten nicht geprüft werden. Die Linkprüfung ist vorübergehend ausgesetzt.</p>}
        <form className={seoStyles.keywordSearch} action="/admin/seo" method="get">
          {selected !== 'alle' && <input type="hidden" name="ansicht" value={selected} />}
          {previewWidth !== 'schmal' && <input type="hidden" name="breite" value={previewWidth} />}
          <label>Suchbegriff prüfen
            <input key={keyword} name="suchbegriff" type="search" defaultValue={keyword} maxLength={120} />
          </label>
          <button type="submit">Prüfen</button>
          {keyword && <Link href={dashboardHref(selected, previewWidth, '')}>Suchbegriff zurücksetzen</Link>}
        </form>
        {keyword && <p>Die Prüfung sucht alle Wörter des Suchbegriffs in den veröffentlichten SEO-Feldern und sichtbaren CMS-Abschnitten.</p>}
        <nav className={`${styles.weekLinks} ${seoStyles.controls}`} aria-label="SEO-Seiten filtern">
          {availableFilters.map(filter => (
            <Link key={filter.key} href={dashboardHref(filter.key, previewWidth)}
              aria-current={selected === filter.key ? 'page' : undefined}>{filter.label} · {pages.filter(matches[filter.key]).length}</Link>
          ))}
        </nav>
        {tasks.length > 0 && <section className={styles.card} aria-labelledby="seo-tasks">
          <h2 id="seo-tasks">Nächste SEO-Aufgaben</h2>
          <SeoTasksDownload tasks={tasks} />
          <ol className={seoStyles.taskList}>
            {tasks.map(task => <li key={task.id}>
              <strong>{task.title}</strong>
              <Link href={task.href}>{task.label}</Link>
            </li>)}
          </ol>
        </section>}
        {visible.length > 0 && <>
          <nav className={`${styles.weekLinks} ${seoStyles.controls}`} aria-label="Breite der Suchvorschau">
            {previewWidths.map(width => <Link key={width.key} href={dashboardHref(selected, width.key)}
              aria-current={width.key === previewWidth ? 'page' : undefined}>{width.label}</Link>)}
          </nav>
          <p>Die Suchvorschau zeigt eine mögliche Darstellung. Suchmaschinen können andere Texte auswählen.</p>
        </>}
        {visible.length === 0 ? <p>Keine Seiten in dieser Ansicht.</p> : <div className={seoStyles.pages} data-preview-width={previewWidth}>
          {visible.map(({ page, draft, published, publicFields, missing, publicMissing, differs, duplicateTitle, duplicateDescription, keywordMatch, linkIssues, sitemapStatus }) => {
            const path = page.slug === '/' ? '/' : `/${page.slug}`;
            const fallbackTitle = page.slug === '/' ? `${design.site_name} – ${design.site_claim}` : `${page.title} | RUNA NATURA`;
            const preview = cmsPageMetadata(page, fallbackTitle);
            const publishedTitle = typeof published?.title === 'string' && published.title ? published.title : page.title;
            const publishedFallback = page.slug === '/' ? fallbackTitle : `${publishedTitle} | RUNA NATURA`;
            const publicPreview = cmsPageMetadata(published, publishedFallback);
            return <article className={styles.card} key={page.id}>
              <h2>{page.title}</h2>
              <div className={seoStyles.statusList}>
                {missing && <span className={styles.status}>
                  {draft.title ? 'SEO-Beschreibung fehlt' : draft.description ? 'SEO-Titel fehlt' : 'SEO-Titel und Beschreibung fehlen'}
                </span>}
                {publicMissing && <span className={styles.status}>
                  Veröffentlicht fehlt: {publicFields.title ? 'SEO-Beschreibung' : publicFields.description ? 'SEO-Titel' : 'SEO-Titel und Beschreibung'}
                </span>}
                {sitemapStatus === 'listed' && <span className={styles.status}>In der Sitemap</span>}
                {sitemapStatus === 'missing' && <span className={styles.status}>Fehlt in der Sitemap</span>}
                {sitemapStatus === 'excluded' && <span className={styles.status}>Ausserhalb der CMS-Sitemap-Regeln</span>}
                {differs && <span className={styles.status}>SEO-Entwurf weicht ab</span>}
                {!published && !publishedResult.error && <span className={styles.status}>Keine veröffentlichte CMS-Fassung</span>}
              </div>
              {duplicateTitle && <DuplicateField label="SEO-Titel" peers={duplicateTitle} slug={page.slug} />}
              {duplicateDescription && <DuplicateField label="SEO-Beschreibung" peers={duplicateDescription} slug={page.slug} />}
              {keyword && !publishedResult.error && (keywordMatch
                ? <dl className={seoStyles.keywordResult} aria-label="Suchbegriffsprüfung der veröffentlichten Fassung">
                  <div><dt>SEO-Titel</dt><dd>{keywordMatch.title ? 'Gefunden' : 'Fehlt'}</dd></div>
                  <div><dt>SEO-Beschreibung</dt><dd>{keywordMatch.description ? 'Gefunden' : 'Fehlt'}</dd></div>
                  <div><dt>CMS-Abschnitte</dt><dd>{keywordMatch.content === null ? 'Nicht prüfbar' : keywordMatch.content ? 'Gefunden' : 'Fehlt'}</dd></div>
                </dl>
                : <p>Für die Suchbegriffsprüfung ist eine veröffentlichte CMS-Fassung nötig.</p>)}
              {linkIssues.length > 0 && <details className={seoStyles.sitemapDetails}>
                <summary>Interne CMS-Links prüfen · {linkIssues.length}</summary>
                <ul>
                  {linkIssues.map(({ label, url, pageId, redirectTo, sectionId }, index) => <li key={`${url}-${index}`}>
                    <strong>{label}</strong> · {url} · {redirectTo
                      ? <>Weiterleitung auf {redirectTo}. Verlinke das Ziel direkt.</> : pageId
                      ? <Link href={editorHref(pageId)}>CMS-Entwurf des Ziels ansehen</Link>
                      : 'Ziel unter den bekannten Seiten nicht gefunden'}
                    {sectionId && <> · <Link href={`${editorHref(page.id)}#abschnitt-${encodeURIComponent(sectionId)}`}>Abschnitt bearbeiten</Link></>}
                  </li>)}
                </ul>
                <Link href={editorHref(page.id)}>Verlinkung auf dieser Seite bearbeiten</Link>
              </details>}
              <div className={seoStyles.previews}>
                <SearchPreview label="Suchvorschau des Entwurfs" path={path} {...preview} />
                {published && <SearchPreview label="Suchvorschau der veröffentlichten CMS-Fassung" path={path} {...publicPreview} />}
              </div>
              <div className={seoStyles.actions}>
                <Link href={seoHref(page.id)} aria-label={`SEO-Felder für ${page.title} bearbeiten`}>SEO-Felder bearbeiten</Link>
                {differs && !missing && <Link href={editorHref(page.id)} aria-label={`Veröffentlichung von ${page.title} prüfen`}>
                  Veröffentlichung prüfen
                </Link>}
              </div>
            </article>;
          })}
        </div>}
      </>}
    </section>
  );
}

function SearchPreview({ label, path, title, description }: { label: string; path: string; title: string; description: string }) {
  return <section className={seoStyles.preview}>
    <h3>{label}</h3>
    <div className={seoStyles.snippet}>
      <p className={seoStyles.previewPath}>{path}</p>
      <p className={seoStyles.previewTitle}>{title}</p>
      <p className={seoStyles.previewDescription}>{description}</p>
    </div>
  </section>;
}

function DuplicateField({ label, peers, slug }: { label: string; peers: string[]; slug: string }) {
  const otherPaths = peers.filter(peer => peer !== slug).map(peer => peer === '/' ? '/' : `/${peer}`);
  return <p><strong>{label} auch veröffentlicht auf</strong> {otherPaths.join(', ')}</p>;
}
