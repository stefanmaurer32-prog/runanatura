import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isMaterialSlug } from '../../../lib/runa-courses';
import { getPublicLearningOffer, publicLearningCatalogPath } from '../../../lib/public-learning-offers';
import PublicLearningOfferContent from '../../../components/PublicLearningOfferContent';
import styles from '../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Lernangebot | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function PublicLearningOfferPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();
  const offer = await getPublicLearningOffer(slug);
  if (!offer) notFound();

  return <section className={styles.members}>
    {offer.listed && <Link href={publicLearningCatalogPath}>Zur Lernwerkstatt</Link>}
    <PublicLearningOfferContent offer={offer} />
    <div className={styles.materialActions}>
      <Link className={styles.primary} href={`/mitglieder/kursmaterial/${slug}`} prefetch={false}>Zum Angebot im Mitgliederbereich</Link>
    </div>
  </section>;
}
