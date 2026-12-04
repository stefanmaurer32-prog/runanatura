import { notFound } from 'next/navigation';
import { CompassPublication, compassDestinations, getPublishedCompass } from '../../lib/runa-compass';
import { getRunaMember } from '../../lib/runa-member';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../lib/runa-registration';
import styles from '../../app/mitglieder/members.module.css';
import Compass from './Compass';

export default async function PublishedCompass({ slug, publicPage = false }: { slug: string; publicPage?: boolean }) {
  const compass: CompassPublication | null = await getPublishedCompass(slug);
  if (!compass) notFound();
  const [links, registration, member] = await Promise.all([
    compassDestinations(compass.definition),
    publicPage && getMemberAuthOrigin() ? getRegistrationDocuments() : null, getRunaMember()
  ]);
  return (
    <section className={styles.members}>
      {!publicPage && <a href="/mitglieder">Zum Mitgliederbereich</a>}
      <Compass definition={compass.definition} destinations={links} registrationHref={registration && !member ? '/mitglieder/registrieren' : undefined}
        savedResult={member ? {slug,revision:compass.source_revision} : undefined} />
    </section>
  );
}
