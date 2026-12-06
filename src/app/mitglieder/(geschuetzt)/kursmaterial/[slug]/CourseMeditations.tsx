import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import Link from 'next/link';
import { memberCourseLessonHref } from '../../../../../lib/course-links';
import type { CourseAudioReference } from '../../../../../lib/course-media-references';
import { meditationInLibraryHref } from '../../../../../lib/meditation-format';
import styles from '../../../members.module.css';

export default function CourseMeditations({ slug, references, titles }: {
  slug: string;
  references: CourseAudioReference[];
  titles: Map<string, string>;
}) {
  const meditations = references.flatMap(reference => {
    const title = titles.get(reference.audioId);
    return title ? [{ ...reference, title }] : [];
  });
  if (!meditations.length) return null;

  return <section id="kursmeditationen" className={styles.view} aria-labelledby="kursmeditationen-titel">
    <h2 id="kursmeditationen-titel">Meditationen zum Lerninhalt</h2>
    <ul className={styles.materialCards}>
      {meditations.map(({ audioId, title, usages }) => {
        const lessons = new Map(usages.map(usage => [usage.lessonId, usage]));
        return <li key={audioId} className={styles.card}>
          <h3 className={styles.materialText}>{title}</h3>
          <a href={meditationInLibraryHref(audioId, { slug })} className={memberNavigationItem}>In der Audiothek öffnen</a>
          <ul>
            {[...lessons.values()].map(({ chapter, lesson, lessonId }) => <li key={lessonId}>
              <Link href={memberCourseLessonHref(slug, lessonId)} prefetch={false}>{chapter} · {lesson}</Link>
            </li>)}
          </ul>
        </li>;
      })}
    </ul>
  </section>;
}
