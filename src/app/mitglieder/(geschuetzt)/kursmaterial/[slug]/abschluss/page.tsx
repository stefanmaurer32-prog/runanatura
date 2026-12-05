import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CourseCompletionDocument from '../../../../../../components/CourseCompletionDocument';
import { isCourseFullyCompleted } from '../../../../../../lib/course-curriculum';
import { getVisibleMaterial, isMaterialSlug } from '../../../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../../../lib/runa-member';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Persönliche Abschlussübersicht | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function CourseCompletionPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string | string[]; lektionen?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (!isMaterialSlug(slug)) notFound();
  const member = await requireRunaMember();
  const material = await getVisibleMaterial(member, slug);
  const chapters = material?.content.chapters;
  if (!material || !chapters || !isCourseFullyCompleted(chapters, material.completedLessons)) notFound();
  const showName = query.name !== 'aus';
  const showLessons = query.lektionen === 'ein';
  const profile = showName
    ? await member.supabase.from('profiles').select('first_name,last_name').eq('id', member.user.id).maybeSingle()
    : null;
  const name = [profile?.data?.first_name, profile?.data?.last_name]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .map(part => part.trim()).join(' ');
  const base = `/mitglieder/kursmaterial/${slug}`;
  return <CourseCompletionDocument title={material.content.title} workbook={material.content.workbook} chapters={chapters}
    name={name} showName={showName} showLessons={showLessons} href={`${base}/abschluss`}
    backHref={base} backLabel="Zurück zur Lernübersicht" />;
}
