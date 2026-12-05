import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isMaterialSlug, requireCourseAdmin } from '../../../../../lib/runa-courses';
import { getAdminCourseParticipants, readParticipantFilters } from '../../../../../lib/runa-course-participants';
import styles from '../../../../mitglieder/members.module.css';
import CourseParticipantsView from './CourseParticipantsView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kursteilnehmende | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AdminCourseParticipantsPage({ params }: { params: Promise<{ slug: string }> }) {
  const admin = await requireCourseAdmin();
  const { slug } = await params;
  if (!isMaterialSlug(slug)) notFound();
  const filters = readParticipantFilters({});
  const overview = await getAdminCourseParticipants(admin, slug, filters).catch(() => undefined);
  if (overview === null) notFound();
  const base = `/admin/kursmaterial/${slug}`;

  return <section className={styles.members}>
    <div className={styles.materialActions}>
      <Link href={`${base}/fortschritt`}>Kursfortschritt</Link>
      <Link href={`${base}#kurszugang`}>Kurszugänge verwalten</Link>
    </div>
    <h1>Teilnehmende</h1>
    <CourseParticipantsView slug={slug} initial={{ overview: overview ?? null, filters }} />
  </section>;
}
