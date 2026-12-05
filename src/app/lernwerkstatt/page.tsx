import type { Metadata } from 'next';
import Link from 'next/link';
import CoursePresentation from '../../components/CoursePresentation';
import { listPublicLearningOffers, publicLearningCatalogPath, publicLearningOfferPath } from '../../lib/public-learning-offers';
import { createTextSearch } from '../../lib/search-text';
import styles from '../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Lernwerkstatt | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function LearningCatalogPage({ searchParams }: {
  searchParams: Promise<{ suche?: string | string[]; format?: string | string[] }>;
}) {
  const query = await searchParams;
  const search = typeof query.suche === 'string' ? query.suche.trim().slice(0, 120) : '';
  const format = query.format === 'kurs' || query.format === 'arbeitsbuch' ? query.format : '';
  const workbook = format ? format === 'arbeitsbuch' : undefined;
  const offers = await listPublicLearningOffers(workbook).catch(() => null);
  const matches = createTextSearch(search);
  const filtered = offers?.filter(offer => matches(
    `${offer.title} ${offer.summary} ${offer.details.audience ?? ''} ${offer.details.offerHighlights ?? ''}`
  ));

  return <section className={styles.members}>
    <Link href="/angebote">Zu den Angeboten von Runa Natura</Link>
    <h1>Runa Lernwerkstatt</h1>
    <section className={styles.profile} aria-label="Lernangebote filtern">
      <form method="get" action={publicLearningCatalogPath}>
        <div className={styles.materialActions}>
          <label>Lernangebote suchen
            <input name="suche" type="search" maxLength={120} defaultValue={search} />
          </label>
          <div>
            <label htmlFor="learning-catalog-format">Lernformat</label>
            <select id="learning-catalog-format" name="format" defaultValue={format}>
              <option value="">Kurse und Arbeitsbücher</option>
              <option value="kurs">Kurse</option>
              <option value="arbeitsbuch">Arbeitsbücher</option>
            </select>
          </div>
        </div>
        <div className={styles.materialActions}>
          <button type="submit" className={styles.secondary}>Angebote anzeigen</button>
          {(search || format) && <Link href={publicLearningCatalogPath}>Filter zurücksetzen</Link>}
        </div>
      </form>
    </section>
    {!filtered ? <p role="alert">Die Lernangebote konnten gerade nicht geladen werden.</p>
      : filtered.length === 0 ? <p>{search || format ? 'Zu diesen Filtern gibt es keine passenden Lernangebote.' : 'Zurzeit sind hier keine Lernangebote gelistet.'}</p>
      : <ul className={`${styles.materialCards} ${styles.cards}`}>
        {filtered.map(offer => <li key={offer.slug} className={styles.card}>
          <CoursePresentation details={offer.details} coverOnly />
          <p>{offer.is_workbook ? 'Arbeitsbuch' : 'Online-Kurs'}</p>
          <h2><Link href={publicLearningOfferPath(offer.slug)}>{offer.title}</Link></h2>
          {offer.summary && <p>{offer.summary}</p>}
        </li>)}
      </ul>}
  </section>;
}
