import { notFound } from 'next/navigation';
import { CompassPublication, compassDestinations, getPublishedCompass } from '../../lib/runa-compass';
import { primaryCompass } from '../../lib/compass-definition';
import { getRunaMember } from '../../lib/runa-member';
import { compassTransferAvailable } from '../../lib/compass-transfer';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../lib/runa-registration';
import styles from '../../app/mitglieder/members.module.css';
import Compass from './Compass';

export default async function PublishedCompass({ slug, publicPage = false }: { slug: string; publicPage?: boolean }) {
  const compass: CompassPublication | null = await getPublishedCompass(slug);
  if (!compass) notFound();
  const [links,registration,member,defaultCompass] = await Promise.all([
    compassDestinations(compass.definition),
    publicPage && getMemberAuthOrigin() ? getRegistrationDocuments() : null,
    getRunaMember(),
    compass.audience!=='public' && slug!==primaryCompass ? getPublishedCompass(primaryCompass).catch(()=>null) : null
  ]);
  const shareSlug=compass.audience==='public' ? slug : defaultCompass?.audience==='public' ? primaryCompass : null;
  const handoff=publicPage&&compass.audience==='public'&&!member&&compassTransferAvailable();
  return (
    <section className={styles.members}>
      {!publicPage && <a href="/mitglieder">Zum Mitgliederbereich</a>}
      <Compass definition={compass.definition} destinations={links} registrationHref={registration && !member && !handoff ? '/mitglieder/registrieren' : undefined}
        sharing={{publicCompassSlug:shareSlug}}
        guestResult={handoff ? {slug,revision:compass.source_revision,registration:Boolean(registration)} : undefined}
        savedResult={member ? {slug,revision:compass.source_revision} : undefined} />
    </section>
  );
}
