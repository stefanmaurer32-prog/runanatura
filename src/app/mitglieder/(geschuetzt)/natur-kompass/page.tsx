import type { Metadata } from 'next';
import { requireRunaMember } from '../../../../lib/runa-member';
import { primaryCompass } from '../../../../lib/compass-definition';
import PublishedCompass from '../../../../components/compass/PublishedCompass';

export const dynamic='force-dynamic';
export const metadata: Metadata = { title: 'Runa Natur Kompass | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberCompass() {
  await requireRunaMember();
  return <PublishedCompass slug={primaryCompass} />;
}
