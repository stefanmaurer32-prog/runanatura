import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import styles from '../admin-sections.module.css';

export const metadata: Metadata = { title: 'SEO | RUNA NATURA', robots: { index: false, follow: false } };

export default async function SeoAdminPage() {
  const { supabase } = await requireAdminSectionUser();
  const { data: pages, error } = await supabase.from('cms_pages')
    .select('id,title,slug,seo_title,seo_description').neq('status', 'archived').order('sort_order').order('title');

  return (
    <section className={styles.page}>
      <h1>SEO</h1>
      {error ? <p role="alert">Die Seitendaten konnten nicht geladen werden.</p> : pages.length === 0 ? (
        <p>Es sind noch keine bearbeitbaren Seiten vorhanden.</p>
      ) : (
        <div className={styles.cards}>
          {pages.map(page => (
            <article className={styles.card} key={page.id}>
              <h2>{page.title}</h2>
              <p>{page.slug === '/' ? '/' : `/${page.slug}`}</p>
              <dl>
                <dt>SEO-Titel</dt>
                <dd>{page.seo_title?.trim() || 'Offen'}</dd>
                <dt>SEO-Beschreibung</dt>
                <dd>{page.seo_description?.trim() || 'Offen'}</dd>
              </dl>
              <Link href={`/admin/webseiten#seo-${page.id}`} aria-label={`SEO-Felder für ${page.title} bearbeiten`}>SEO-Felder bearbeiten</Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
