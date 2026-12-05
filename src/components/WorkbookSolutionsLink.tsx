import Link from 'next/link';
import { courseQuizSolutions, type CourseChapter } from '../lib/course-curriculum';

export default function WorkbookSolutionsLink({ path, query, chapters }: {
  path: string;
  query: URLSearchParams;
  chapters: CourseChapter[];
}) {
  if (!courseQuizSolutions(chapters.flatMap(chapter => chapter.lessons)).length) return null;
  const next = new URLSearchParams(query);
  const hidden = next.get('loesungen') === 'aus';
  if (hidden) next.delete('loesungen');
  else next.set('loesungen', 'aus');
  return (
    <Link href={next.size ? `${path}?${next}` : path} prefetch={false}>
      {hidden ? 'Lösungen einblenden' : 'Lösungen ausblenden'}
    </Link>
  );
}
