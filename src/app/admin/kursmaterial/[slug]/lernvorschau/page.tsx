import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseBlocks from '../../../../../components/CourseBlocks';
import { listCourseAudioChoices } from '../../../../../lib/runa-audio';
import { getAdminMaterial, getMaterialVersion, isMaterialSlug, readMaterialVersionId, requireCourseAdmin } from '../../../../../lib/runa-courses';
import styles from '../../../../mitglieder/members.module.css';
import LessonPreviewWidth from './LessonPreviewWidth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Lektionsvorschau | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function LessonPreviewPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lektion?: string | string[]; fassung?: string | string[] }>;
}) {
  const [{ slug }, { lektion, fassung }] = await Promise.all([params, searchParams]);
  const versionId = readMaterialVersionId(fassung);
  if (!isMaterialSlug(slug) || (fassung !== undefined && versionId === null)) notFound();
  const admin = await requireCourseAdmin();
  const content = versionId === null
    ? (await getAdminMaterial(admin, slug))?.draft
    : (await getMaterialVersion(admin, slug, versionId))?.content;
  if (!content?.chapters) notFound();

  const lessons = content.chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ chapter, lesson })));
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
  const lessonHref = (id: string) => {
    const query = new URLSearchParams({ lektion: id });
    if (versionId !== null) query.set('fassung', String(versionId));
    return `${editPath}/lernvorschau?${query}`;
  };
  const backHref = versionId === null ? `${editPath}#material-preview`
    : `${editPath}?fassung=${versionId}#versionsverlauf`;

  return <section className={styles.members}>
    <Link href={backHref}>{versionId === null ? 'Zurück zum gespeicherten Entwurf' : 'Zur Fassung im Versionsverlauf'}</Link>
    <h1>{content.title}</h1>
    <p className={styles.notice}>
      {versionId === null ? 'Lektionsvorschau des gespeicherten Entwurfs.' : 'Lektionsvorschau der ausgewählten Fassung.'}
      {' '}Deine Testeingaben werden beim Verlassen der Lektion verworfen.
    </p>
    <LessonPreviewWidth>
      <div className={styles.courseLayout}>
        <nav className={styles.courseContents} aria-label="Lektionen in der Vorschau">
          {content.chapters.filter(item => item.lessons.length > 0).map(item => <section key={item.id}>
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
    </LessonPreviewWidth>
  </section>;
}
