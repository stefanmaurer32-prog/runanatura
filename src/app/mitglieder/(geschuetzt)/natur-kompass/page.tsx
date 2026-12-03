import type { Metadata } from 'next';

import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import Compass from './Compass';

export const metadata: Metadata = { title: 'Runa Natur Kompass | RUNA NATURA', robots: { index: false, follow: false } };

export default async function NatureCompassPage() {
  await requireRunaMember();

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>Runa Natur Kompass</h1>
      <p>Sechs Fragen helfen dir herauszufinden, was dir gerade guttun könnte. Wähle jeweils die Antwort, die am besten zu dir passt.</p>
      <Compass />
    </section>
  );
}
