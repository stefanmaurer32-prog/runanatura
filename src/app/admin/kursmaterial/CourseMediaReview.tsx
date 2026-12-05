import { courseDraftFileReferences } from '../../../lib/course-media-references';
import { checkCourseMedia, type MaterialContent } from '../../../lib/runa-courses';
import CourseMediaReviewPanel from './CourseMediaReviewPanel';

type VersionScope = { kind: 'planung' | 'verlauf'; id: number };

export default async function CourseMediaReview({ member, slug, content, requested, version }: {
  member: Parameters<typeof checkCourseMedia>[0];
  slug: string;
  content: MaterialContent;
  requested: boolean;
  version?: VersionScope;
}) {
  const hasFiles = courseDraftFileReferences(content.chapters ?? [], content.details).length > 0;
  if (!requested && !hasFiles) return null;

  const result = requested
    ? await checkCourseMedia(member, content.chapters, { includeImages: true, coursePage: content.details }).catch(() => null)
    : undefined;
  return <CourseMediaReviewPanel key={version ? `${version.kind}-${version.id}` : 'draft'}
    slug={slug} version={version} initialResult={result} />;
}
