import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CourseBlocks from '../../../../../components/CourseBlocks';
import { courseAudioIds } from '../../../../../lib/course-curriculum';
import { getCourseAudioTitles, listCourseAudioChoices } from '../../../../../lib/runa-audio';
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
  searchParams: Promise<{ lektion?: string | string[]; fassung?: string | string[]; quelle?: string | string[] }>;
}) {
  const [{ slug }, { lektion, fassung, quelle }] = await Promise.all([params, searchParams]);
  const versionId = readMaterialVersionId(fassung);
  const published = quelle === 'veroeffentlicht';
  if (!isMaterialSlug(slug) || (fassung !== undefined && versionId === null)
    || (quelle !== undefined && (!published || fassung !== undefined))) notFound();
  const admin = await requireCourseAdmin();
  const material = versionId === null ? await getAdminMaterial(admin, slug) : null;
  if (published && !material?.visible) notFound();
  const content = versionId !== null
    ? (await getMaterialVersion(admin, slug, versionId))?.content
    : published ? material?.published : material?.draft;
  if (!content?.chapters) notFound();

  const lessons = content.chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ chapter, lesson })));
  const index = lektion === undefined ? 0 : lessons.findIndex(entry => entry.lesson.id === lektion);
  const current = lessons[index];
  if (!current) notFound();
  const { chapter, lesson } = current;
  const previous = lessons[index - 1]?.lesson;
  const next = lessons[index + 1]?.lesson;
  const audioIds = courseAudioIds([lesson]);
  const audioTitles = published
    ? await getCourseAudioTitles(admin, audioIds).catch(() => undefined)
    : new Map((audioIds.length ? await listCourseAudioChoices(admin).catch(() => []) : [])
      .map(choice => [choice.id, choice.title]));
  const editPath = `/admin/kursmaterial/${slug}`;
  const lessonHref = (id: string) => {
    const query = new URLSearchParams({ lektion: id });
    if (versionId !== null) query.set('fassung', String(versionId));
    if (published) query.set('quelle', 'veroeffentlicht');
    return `${editPath}/lernvorschau?${query}`;
  };
  const backHref = versionId === null ? `${editPath}#material-preview`
    : `${editPath}?fassung=${versionId}#versionsverlauf`;
  const backLabel = published ? 'Zurück zur Kursverwaltung'
    : versionId === null ? 'Zurück zum gespeicherten Entwurf' : 'Zur Fassung im Versionsverlauf';
  const description = published ? 'Lektionsvorschau der aktuell veröffentlichten Fassung.'
    : versionId === null ? 'Lektionsvorschau des gespeicherten Entwurfs.' : 'Lektionsvorschau der ausgewählten Fassung.';
  const sourceKey = published ? 'published' : versionId ?? 'draft';
  const alternateContent = published ? material?.draft : material?.visible ? material.published : null;
  const alternateQuery = new URLSearchParams({ lektion: lesson.id });
  if (!published) alternateQuery.set('quelle', 'veroeffentlicht');
  const hasAlternateLesson = alternateContent?.chapters?.some(item => item.lessons.some(entry => entry.id === lesson.id));

  return <section className={styles.members}>
    <Link href={backHref}>{backLabel}</Link>
    <h1>{content.title}</h1>
    <p className={styles.notice}>
      {description}
      {' '}Deine Testeingaben werden beim Verlassen der Lektion verworfen.
    </p>
    {hasAlternateLesson && <p>
      <Link href={`${editPath}/lernvorschau?${alternateQuery}`} prefetch={false}>
        {published ? 'Diese Lektion im Entwurf ansehen' : 'Diese Lektion in der veröffentlichten Fassung ansehen'}
      </Link>
    </p>}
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
          <CourseBlocks key={`${sourceKey}-${lesson.id}`} blocks={lesson.blocks} audioTitles={audioTitles} mode="participant-preview" />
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
