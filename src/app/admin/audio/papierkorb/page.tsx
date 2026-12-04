import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../../lib/runa-audio';
import styles from '../../../mitglieder/members.module.css';
import { retryAudioCleanup } from './actions';
import TrashSelection from './TrashSelection';
import { audioFileSummary, trashPageSize, type AudioTrashEntry } from './types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Papierkorb | RUNA NATURA', robots: { index: false, follow: false } };

const messages = new Map([
  ['bestaetigen', 'Wähle die Meditationen aus und gib das Bestätigungswort ein.'],
  ['geloescht', 'Die ausgewählten Meditationen und ihre eigenen Dateien wurden gelöscht.'],
  ['pruefen', 'Einträge mit neuen Verknüpfungen oder Änderungen wurden übersprungen. Prüfe den aktuellen Papierkorb.'],
  ['dateien', 'Für einige Einträge ist die Dateibereinigung noch offen. Sie lässt sich im Protokoll fortsetzen.'],
  ['bereinigt', 'Die Dateibereinigung ist abgeschlossen.']
]);
const localDate = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' });
const logFields = 'entry_id,title,requested_at,cleaned_at,file_count,bytes';
type PurgeLog = Omit<AudioTrashEntry, 'blockers' | 'revision'> & { requested_at: string; cleaned_at: string | null };

function pageLink(page: number) {
  return '/admin/audio/papierkorb' + (page > 1 ? '?seite=' + page : '');
}

export default async function AudioTrashPage({
  searchParams
}: {
  searchParams: Promise<{ meldung?: string; teilweise?: string; seite?: string }>;
}) {
  const { supabase } = await requireAudioAdmin();
  const params = await searchParams;
  const page = typeof params.seite === 'string' && /^[1-9]\d{0,3}$/.test(params.seite) ? Number(params.seite) : 1;
  const [preview, pending, finished] = await Promise.all([
    supabase.rpc('runa_audio_trash_preview', { p_offset: (page - 1) * trashPageSize }),
    supabase.from('runa_audio_purge_log').select(logFields).is('cleaned_at', null).order('requested_at').limit(30),
    supabase.from('runa_audio_purge_log').select(logFields).not('cleaned_at', 'is', null).order('requested_at', { ascending: false }).limit(10)
  ]);
  const items = (preview.data ?? []) as AudioTrashEntry[];
  const logs = [...(pending.data ?? []), ...(finished.data ?? [])] as PurgeLog[];
  const message = typeof params.meldung === 'string' ? messages.get(params.meldung) : undefined;

  return (
    <section className={styles.members}>
      <Link href="/admin/audio?ansicht=papierkorb">Zur Meditationsbibliothek</Link>
      <h1>Papierkorb leeren</h1>
      {message && <p className={styles.notice} role="status">{message} {params.teilweise === '1' && messages.get('pruefen')}</p>}
      <section className={styles.profile} aria-labelledby="trash-delete-items">
        <h2 id="trash-delete-items">Meditationen zur Löschung prüfen</h2>
        {preview.error ? <p role="alert">Die Prüfung konnte nicht geladen werden.</p> : items.length === 0 ? (
          <p>{page === 1 ? 'Der Papierkorb ist leer.' : 'Auf dieser Seite gibt es keine Einträge.'}</p>
        ) : <TrashSelection items={items.slice(0, trashPageSize)} />}
        {(page > 1 || items.length > trashPageSize) && (
          <nav className={styles.materialActions} aria-label="Papierkorbseiten">
            {page > 1 && <Link href={pageLink(page - 1)}>Vorherige Seite</Link>}
            {items.length > trashPageSize && <Link href={pageLink(page + 1)}>Nächste Seite</Link>}
          </nav>
        )}
      </section>
      <section className={styles.profile} aria-labelledby="trash-log">
        <h2 id="trash-log">Löschprotokoll</h2>
        {(pending.error || finished.error) && <p role="alert">Das Protokoll konnte nicht vollständig geladen werden.</p>}
        {logs.length === 0 && !pending.error && !finished.error && <p>Es wurden noch keine Meditationen endgültig gelöscht.</p>}
        {logs.length > 0 && (
          <ul className={styles.materialCards}>
            {logs.map(entry => (
              <li key={entry.entry_id} className={styles.card}>
                <h3>{entry.title}</h3>
                <p>{localDate.format(new Date(entry.requested_at))} · {audioFileSummary(entry.file_count, entry.bytes)}</p>
                {entry.cleaned_at ? <p>Abgeschlossen</p> : (
                  <form action={retryAudioCleanup.bind(null, entry.entry_id)}>
                    <p>Dateibereinigung offen</p>
                    <button className={styles.secondary}>Dateibereinigung fortsetzen</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
