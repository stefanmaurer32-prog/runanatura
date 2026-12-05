import { courseDraftFileReferences, type CourseMediaReviewScope } from '../../../lib/course-media-references';
import { checkCourseMedia, type MaterialContent } from '../../../lib/runa-courses';
import CourseMediaReviewPanel from './CourseMediaReviewPanel';

export default async function CourseMediaReview({ member, slug, content, requested, version }: {
  member: Parameters<typeof checkCourseMedia>[0];
  slug: string;
  content: MaterialContent;
  requested: boolean;
  version?: CourseMediaReviewScope;
}) {
  const hasFiles = courseDraftFileReferences(content.chapters ?? [], content.details).length > 0;
  if (!requested && !hasFiles) return null;

  const result = requested
    ? await checkCourseMedia(member, content.chapters, { includeImages: true, coursePage: content.details }).catch(() => null)
    : undefined;
  const reviewKey = version ? `${version.kind}-${version.kind === 'veroeffentlicht' ? version.publishedAt : version.id}` : 'draft';
  return <CourseMediaReviewPanel key={reviewKey}
    slug={slug} version={version} initialResult={result} />;
}
