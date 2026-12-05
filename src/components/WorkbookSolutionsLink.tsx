import Link from 'next/link';
import { courseSelfCheckSolutions, courseReflectionExamples, type CourseChapter } from '../lib/course-curriculum';

export default function WorkbookSolutionsLink({ path, query, chapters }: {
  path: string;
  query: URLSearchParams;
  chapters: CourseChapter[];
}) {
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  const hasSolutions = courseSelfCheckSolutions(lessons).length > 0;
  const hasExamples = courseReflectionExamples(lessons).length > 0;
  if (!hasSolutions && !hasExamples) return null;
  const label = hasSolutions && hasExamples ? 'Lösungen und Beispielimpulse' : hasExamples ? 'Beispielimpulse' : 'Lösungen';
  const next = new URLSearchParams(query);
  const hidden = next.get('loesungen') === 'aus';
  if (hidden) next.delete('loesungen');
  else next.set('loesungen', 'aus');
  return (
    <Link href={next.size ? `${path}?${next}` : path} prefetch={false}>
      {label} {hidden ? 'einblenden' : 'ausblenden'}
    </Link>
  );
}
