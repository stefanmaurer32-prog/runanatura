import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CourseCompletionDocument from '../../../../../components/CourseCompletionDocument';
import { getAdminMaterial, getMaterialVersion, isMaterialSlug, readMaterialVersionId, requireCourseAdmin } from '../../../../../lib/runa-courses';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Druckvorschau der Abschlussübersicht | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AdminCourseCompletionPreview({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ fassung?: string | string[]; name?: string | string[]; lektionen?: string | string[] }>;
}) {
  const admin = await requireCourseAdmin();
  const [{ slug }, { fassung, name, lektionen }] = await Promise.all([params, searchParams]);
  const version = readMaterialVersionId(fassung);
  if (!isMaterialSlug(slug) || (fassung !== undefined && version === null)) notFound();

  const content = version === null ? (await getAdminMaterial(admin, slug))?.draft
    : (await getMaterialVersion(admin, slug, version))?.content;
  if (!content?.chapters?.some(chapter => chapter.lessons.length > 0)) notFound();

  const base = `/admin/kursmaterial/${slug}`;
  return <CourseCompletionDocument title={content.title} workbook={content.workbook} chapters={content.chapters}
    name="Runa Testperson" showName={name !== 'aus'} showLessons={lektionen === 'ein'} href={`${base}/abschlussvorschau`}
    backHref={version === null ? `${base}#material-preview` : `${base}?fassung=${version}#versionsverlauf`}
    backLabel={version === null ? 'Zurück zum Kurseditor' : 'Zur Fassung im Versionsverlauf'} previewVersion={version ?? 'draft'} />;
}
