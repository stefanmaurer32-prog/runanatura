import type { Metadata } from 'next';
import PublishedCompass from '../../components/compass/PublishedCompass';
import { primaryCompass } from '../../lib/compass-definition';

export const dynamic='force-dynamic';
export const metadata: Metadata = { title: 'Runa Natur Kompass | RUNA NATURA' };

export default function NatureCompass() {
  return <PublishedCompass slug={primaryCompass} publicPage />;
}
