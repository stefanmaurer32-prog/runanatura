import type { Metadata } from 'next';

import { natureImpulse } from '../../../../lib/nature-impulse';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';

export const metadata: Metadata = { title: 'Naturimpuls | RUNA NATURA', robots: { index: false, follow: false } };

export default async function NatureImpulsePage() {
  await requireRunaMember();

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>{natureImpulse.title}</h1>
      <p>{natureImpulse.introduction}</p>
      <ol className={styles.card}>
        {natureImpulse.steps.map(step => <li key={step}>{step}</li>)}
      </ol>
      <a href="/mitglieder/naturimpuls/download">Text herunterladen</a>
    </section>
  );
}
