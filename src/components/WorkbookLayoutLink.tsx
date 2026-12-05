import Link from 'next/link';

export default function WorkbookLayoutLink({ path, query, lessonCount }: {
  path: string;
  query: URLSearchParams;
  lessonCount: number;
}) {
  if (lessonCount < 2) return null;
  const next = new URLSearchParams(query);
  const separate = next.get('layout') === 'seiten';
  if (separate) next.delete('layout');
  else next.set('layout', 'seiten');

  return <Link href={next.size ? `${path}?${next}` : path} prefetch={false}>
    {separate ? 'Kompakt drucken' : 'Lektionen auf getrennten Seiten drucken'}
  </Link>;
}
