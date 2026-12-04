import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getVisibleMaterial, isMaterialSlug } from '../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { changeMaterialProgress } from './actions';
import LessonCourse from './LessonCourse';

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
  if (!material) notFound();

  const message = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const action = changeMaterialProgress.bind(null, slug, material.version, !material.completed);

  return (
    <section className={styles.members}>
      <a href="/mitglieder/kursmaterial">Zur Runa Lernwelt</a>
      <h1>{material.content.title}</h1>
      {material.content.summary && <p>{material.content.summary}</p>}

      {message && <p className={styles.notice} role="status">{message}</p>}

      {material.content.chapters ? (
        <>
          {!lektion && <p className={styles.materialText}>{material.content.text}</p>}
          <LessonCourse slug={slug} version={material.version} chapters={material.content.chapters} completed={material.completedLessons} current={lektion} />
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
