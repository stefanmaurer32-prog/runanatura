import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../../lib/runa-audio';
import styles from '../../../mitglieder/members.module.css';
import { listScripts } from './script-database';
import { themeLabels } from './script-text';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meditationstexte | RUNA NATURA',
  robots: { index: false, follow: false }
};

const scriptDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });

export default async function MeditationScriptsPage() {
  const admin = await requireAudioAdmin();
  const scripts = await listScripts(admin).catch(() => null);

  return (
    <section className={styles.members}>
      <Link href="/admin/audio">Zur Meditationsbibliothek</Link>
      <h1>Meditationstexte</h1>
      <p><Link href="/admin/audio/skripte/neu">Neuen Textentwurf erstellen</Link></p>

      <section className={styles.profile} aria-labelledby="script-list">
        <h2 id="script-list">Textentwürfe</h2>
        {scripts === null ? <p role="alert">Die Textentwürfe konnten nicht geladen werden.</p>
          : scripts.length === 0 ? <p>Es gibt noch keine Meditationstexte.</p>
          : (
            <ul className={styles.materialList}>
              {scripts.map(script => (
                <li key={script.id}>
                  <div>
                    <strong>{script.title}</strong>
                    <p>
                      {themeLabels[script.theme]} · {script.planned_minutes} Min. geplant
                      {' · '}Bearbeitet am <time dateTime={script.updated_at}>{scriptDate.format(new Date(script.updated_at))}</time>
                    </p>
                  </div>
                  <div className={styles.materialActions}>
                    <Link href={`/admin/audio/skripte/${script.id}`} aria-label={`${script.title} bearbeiten`}>Bearbeiten</Link>
                    <Link href={`/admin/audio/skripte/${script.id}/lesen`} aria-label={`${script.title} in der Sprechansicht öffnen`}>Sprechansicht</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>
    </section>
  );
}
