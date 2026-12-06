import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { cmsPageMetadata, cmsSeoFields } from '../../../lib/cms-page-seo';
import { getPublishedDesign } from '../../../lib/design';
import styles from '../admin-sections.module.css';
import seoStyles from './seo.module.css';

export const metadata: Metadata = { title: 'SEO | RUNA NATURA', robots: { index: false, follow: false } };

const filters = [
  { key: 'alle', label: 'Alle Seiten' },
  { key: 'offen', label: 'SEO-Felder offen' },
  { key: 'abweichend', label: 'SEO-Entwurf weicht ab' }
] as const;

export default async function SeoAdminPage({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[] }>;
}) {
  const { supabase } = await requireAdminSectionUser();
  const [{ ansicht }, draftResult, publishedResult, design] = await Promise.all([
    searchParams,
    supabase.from('cms_pages').select('id,title,slug,seo_title,seo_description')
      .neq('status', 'archived').order('sort_order').order('title'),
    supabase.from('cms_published_pages').select('slug,snapshot'),
    getPublishedDesign()
  ]);

  const selected = filters.find(filter => filter.key === ansicht)?.key ?? 'alle';
  const publishedBySlug = new Map((publishedResult.data ?? []).map(page => [page.slug, page.snapshot]));
  const pages = (draftResult.data ?? []).map(page => {
    const draft = cmsSeoFields(page);
    const published = publishedBySlug.get(page.slug);
    const publicFields = cmsSeoFields(published);
    return { page, draft, published,
      missing: !draft.title || !draft.description,
      differs: Boolean(published && (draft.title !== publicFields.title || draft.description !== publicFields.description)) };
  });
  const counts = { alle: pages.length, offen: pages.filter(row => row.missing).length, abweichend: pages.filter(row => row.differs).length };
  const visible = pages.filter(row => selected === 'alle' || (selected === 'offen' ? row.missing : row.differs));

  return (
    <section className={styles.page}>
      <h1>SEO</h1>
      {draftResult.error ? <p role="alert">Die SEO-Felder konnten nicht geladen werden.</p> : <>
        {publishedResult.error && <p role="alert">Die veröffentlichten Fassungen konnten nicht geprüft werden.</p>}
        <nav className={styles.weekLinks} aria-label="SEO-Seiten filtern">
          {filters.filter(filter => filter.key !== 'abweichend' || !publishedResult.error).map(filter => (
            <Link key={filter.key} href={filter.key === 'alle' ? '/admin/seo' : `?ansicht=${filter.key}`}
              aria-current={selected === filter.key ? 'page' : undefined}>{filter.label} · {counts[filter.key]}</Link>
          ))}
        </nav>
        {visible.length === 0 ? <p>Keine Seiten in dieser Ansicht.</p> : <div className={seoStyles.pages}>
          {visible.map(({ page, draft, published, missing, differs }) => {
            const path = page.slug === '/' ? '/' : `/${page.slug}`;
            const fallbackTitle = page.slug === '/' ? `${design.site_name} – ${design.site_claim}` : `${page.title} | RUNA NATURA`;
            const preview = cmsPageMetadata(page, fallbackTitle);
            const publishedTitle = typeof published?.title === 'string' && published.title ? published.title : page.title;
            const publishedFallback = page.slug === '/' ? fallbackTitle : `${publishedTitle} | RUNA NATURA`;
            const publicPreview = cmsPageMetadata(published, publishedFallback);
            return <article className={styles.card} key={page.id}>
              <h2>{page.title}</h2>
              <p>{path}</p>
              <div className={seoStyles.statusList}>
                {missing && <span className={styles.status}>
                  {draft.title ? 'SEO-Beschreibung fehlt' : draft.description ? 'SEO-Titel fehlt' : 'SEO-Titel und Beschreibung fehlen'}
                </span>}
                {differs && <span className={styles.status}>SEO-Entwurf weicht ab</span>}
                {!published && !publishedResult.error && <span className={styles.status}>Keine veröffentlichte CMS-Fassung</span>}
              </div>
              <div className={seoStyles.previews}>
                <SearchPreview label="Suchvorschau des Entwurfs" {...preview} />
                {published && <SearchPreview label="Suchvorschau der veröffentlichten CMS-Fassung" {...publicPreview} />}
              </div>
              <Link href={`/admin/webseiten#seo-${page.id}`} aria-label={`SEO-Felder für ${page.title} bearbeiten`}>SEO-Felder bearbeiten</Link>
            </article>;
          })}
        </div>}
      </>}
    </section>
  );
}

function SearchPreview({ label, title, description }: { label: string; title: string; description: string }) {
  return <section className={seoStyles.preview}>
    <h3>{label}</h3>
    <p className={seoStyles.previewTitle}>{title}</p>
    <p>{description}</p>
  </section>;
}
