import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import PublishedCompass from '../../../components/compass/PublishedCompass';
import { primaryCompass } from '../../../lib/compass-definition';

export const dynamic='force-dynamic';
export const metadata: Metadata = { title: 'Runa Kompass | RUNA NATURA' };

export default async function CustomCompass({ params }: { params: Promise<{ slug: string }> }) {
  const { slug }=await params;
  if (slug===primaryCompass) redirect('/natur-kompass');
  return <PublishedCompass slug={slug} publicPage />;
}
