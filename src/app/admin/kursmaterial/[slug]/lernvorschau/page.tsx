import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseBlocks from '../../../../../components/CourseBlocks';
import { listCourseAudioChoices } from '../../../../../lib/runa-audio';
import { getAdminMaterial, isMaterialSlug, requireCourseAdmin } from '../../../../../lib/runa-courses';
import styles from '../../../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Lektionsvorschau | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function LessonPreviewPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lektion?: string | string[] }>;
}) {
  const [{ slug }, { lektion }] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const admin = await requireCourseAdmin();
  const material = await getAdminMaterial(admin, slug);
  const chapters = material?.draft.chapters;
  if (!material || !chapters) notFound();

  const lessons = chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ chapter, lesson })));
  const index = lektion === undefined ? 0 : lessons.findIndex(entry => entry.lesson.id === lektion);
  const current = lessons[index];
  if (!current) notFound();
  const { chapter, lesson } = current;
  const previous = lessons[index - 1]?.lesson;
  const next = lessons[index + 1]?.lesson;
  const audioChoices = lesson.blocks?.some(block => block.kind === 'audio')
    ? await listCourseAudioChoices(admin).catch(() => [])
    : [];
  const audioTitles = new Map(audioChoices.map(choice => [choice.id, choice.title]));
  const editPath = `/admin/kursmaterial/${slug}`;
  const lessonHref = (id: string) => `${editPath}/lernvorschau?lektion=${encodeURIComponent(id)}`;

  return <section className={styles.members}>
    <Link href={`${editPath}#material-preview`}>Zurück zum gespeicherten Entwurf</Link>
    <h1>{material.draft.title}</h1>
    <p className={styles.notice}>Lektionsvorschau des gespeicherten Entwurfs. Deine Testeingaben werden beim Verlassen der Lektion verworfen.</p>
    <div className={styles.courseLayout}>
      <nav className={styles.courseContents} aria-label="Lektionen in der Vorschau">
        {chapters.filter(item => item.lessons.length > 0).map(item => <section key={item.id}>
          <h2>{item.title}</h2>
          <ol>{item.lessons.map(entry => <li key={entry.id}>
            <Link href={lessonHref(entry.id)} prefetch={false} aria-current={entry.id === lesson.id ? 'page' : undefined}>
              {entry.title}
            </Link>
          </li>)}</ol>
        </section>)}
      </nav>
      <article className={styles.card}>
        <p className={styles.meditationMeta}>{chapter.title}{lesson.minutes ? ` · ${lesson.minutes} Min.` : ''}</p>
        <h2>{lesson.title}</h2>
        {lesson.text && <p className={styles.materialText}>{lesson.text}</p>}
        <CourseBlocks key={lesson.id} blocks={lesson.blocks} audioTitles={audioTitles} mode="participant-preview" />
        {lesson.exercise && <section className={styles.notice}>
          <h3>Praxisübung</h3>
          <p className={styles.materialText}>{lesson.exercise}</p>
        </section>}
        <nav className={styles.materialActions} aria-label="Lektion wechseln">
          {previous && <Link href={lessonHref(previous.id)} prefetch={false}>Vorherige Lektion</Link>}
          {next && <Link href={lessonHref(next.id)} prefetch={false}>Nächste Lektion</Link>}
        </nav>
      </article>
    </div>
  </section>;
}
