import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getCourseCatalogue, getVisibleMaterial, isMaterialSlug } from '../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { changeMaterialProgress } from './actions';
import LessonCourse from './LessonCourse';
import CourseOffer from '../CourseOffer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Runa Lernwelt | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['erledigt', 'Der Lernfortschritt wurde gespeichert.'],
  ['offen', 'Das Material wurde wieder als offen markiert.'],
  ['konflikt', 'Das Material wurde geändert. Prüfe die aktuelle Fassung.'],
  ['fehler', 'Der Lernfortschritt konnte nicht gespeichert werden.']
]);

export default async function MemberCourseMaterialPage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ meldung?: string | string[]; lektion?: string | string[] }>;
}) {
  const [{ slug }, { meldung, lektion }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();

  const member = await requireRunaMember();
  const material = await getVisibleMaterial(member, slug);
  if (!material) {
    const [offer] = await getCourseCatalogue(member, slug);
    if (!offer) notFound();
    return (
      <section className={styles.members}>
        <a href="/mitglieder/kursmaterial">Zur Runa Lernwelt</a>
        <h1>{offer.title}</h1>
        {offer.is_workbook && <p>Digitales Arbeitsbuch</p>}
        {offer.summary && <p>{offer.summary}</p>}
        <section className={styles.profile}>
          <h2>Freischaltung erforderlich</h2>
          <CourseOffer slug={slug} price={offer.price_rappen} packageOnly={offer.package_only} packageNames={offer.package_names} />
        </section>
      </section>
    );
  }

  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const action = changeMaterialProgress.bind(null, slug, material.version, !material.completed);

  return (
    <section className={styles.members}>
      <a href="/mitglieder/kursmaterial">Zur Runa Lernwelt</a>
      <h1>{material.content.title}</h1>
      {material.content.summary && <p>{material.content.summary}</p>}
      {material.content.workbook && <div className={styles.materialActions}>
        <Link href={`/mitglieder/kursmaterial/${slug}/druckansicht`}>Druckansicht öffnen</Link>
      </div>}

      {message && <p className={styles.notice} role="status">{message}</p>}

      {material.content.chapters ? (
        <>
          {!lektion && <p className={styles.materialText}>{material.content.text}</p>}
          <LessonCourse slug={slug} version={material.version} chapters={material.content.chapters} completed={material.completedLessons} current={lektion} workbook={material.content.workbook} />
        </>
      ) : (
        <>
          <article className={styles.card}>
            <p className={styles.materialText}>{material.content.text}</p>
          </article>

          <div className={styles.materialActions}>
            <form action={action}>
              <button type="submit" className={material.completed ? styles.secondary : styles.primary}>
                {material.completed ? 'Wieder als offen markieren' : 'Als erledigt markieren'}
              </button>
            </form>
            <a href={`/mitglieder/kursmaterial/${slug}/download`}>Text herunterladen</a>
            <a href="/mitglieder/community">In der Community austauschen</a>
          </div>
        </>
      )}
    </section>
  );
}
