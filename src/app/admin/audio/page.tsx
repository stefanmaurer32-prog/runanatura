import type { Metadata } from 'next';

import AudioEntryPlayer from '../../../components/AudioEntryPlayer';
import {
  AUDIO_AUTHOR_LIMIT,
  AUDIO_DESCRIPTION_LIMIT,
  AUDIO_TITLE_LIMIT,
  AUDIO_UPLOAD_LIMIT,
  INSIGHT_EMBED_LIMIT,
  listAudioEntries,
  requireAudioAdmin,
  type AudioEntry
} from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import { addInsightAudio, changeAudioEntry } from './actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Audiothek verwalten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const messages = new Map([
  ['entwurf', 'Der Audioeintrag wurde als Entwurf gespeichert.'],
  ['gespeichert', 'Der Audioeintrag wurde aktualisiert.'],
  ['sichtbar', 'Der Audioeintrag ist in der Audiothek für Mitglieder sichtbar.'],
  ['verborgen', 'Der Audioeintrag wurde in der Audiothek ausgeblendet.'],
  ['widget', 'Prüfe den iframe-Code aus dem Insight Timer Publish-Tool und den Titel.'],
  ['quelle', 'Öffne denselben Inhalt auf Insight Timer und kopiere die vollständige Adresse aus der Browserzeile.'],
  ['titellink', 'Hinterlege unter «Angaben bearbeiten» den Direktlink zur Meditation, bevor du sie freigibst.'],
  ['upload-groesse', 'Die MP3-Datei ist grösser als 20 MB.'],
  ['upload-ungueltig', 'Prüfe den Titel und die ausgewählte MP3-Datei.'],
  ['upload-andere-datei', 'Wähle zum Fortsetzen dieselbe MP3-Datei wie beim ersten Upload.'],
  ['upload-fortsetzen', 'Der Entwurf ist gespeichert. Wähle die MP3-Datei erneut, um den Upload abzuschliessen.'],
  ['konflikt', 'Der Audioeintrag wurde zwischenzeitlich geändert. Prüfe den aktuellen Stand.'],
  ['ungueltig', 'Überprüfe die Eingaben.'],
  ['fehler', 'Die Änderung konnte nicht bestätigt werden.']
]);

function DescriptionFields({ entry, optionalTitle = false }: { entry?: AudioEntry; optionalTitle?: boolean }) {
  return (
    <>
      <label>
        <span>{optionalTitle ? 'Titel (optional bei iframe-Code mit Titel)' : 'Titel'}</span>
        <input name="title" defaultValue={entry?.title} maxLength={AUDIO_TITLE_LIMIT} required={!optionalTitle} />
      </label>
      <label>
        <span>Anbieter oder Stimme</span>
        <input name="author" defaultValue={entry?.author} maxLength={AUDIO_AUTHOR_LIMIT} />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="description" rows={2} defaultValue={entry?.description} maxLength={AUDIO_DESCRIPTION_LIMIT} />
      </label>
    </>
  );
}

function InsightSourceField({ value }: { value?: string | null }) {
  return (
    <label>
      <span>Direktlink zum Inhalt auf Insight Timer</span>
      <input name="source" type="url" placeholder="https://insighttimer.com/…" maxLength={1600} defaultValue={value ?? ''} />
    </label>
  );
}

function Mp3FileField() {
  return (
    <label>
      <span>MP3-Datei (bis {AUDIO_UPLOAD_LIMIT / (1024 * 1024)} MB)</span>
      <input type="file" name="audio" accept=".mp3,audio/mpeg" required />
    </label>
  );
}

export default async function AdminAudioPage({
  searchParams
}: {
  searchParams: Promise<{ meldung?: string | string[] }>;
}) {
  const member = await requireAudioAdmin();
  const [{ meldung }, entries] = await Promise.all([searchParams, listAudioEntries(member, true).catch(() => null)]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <a href="/admin">Administration</a>
      <h1>Audiothek verwalten</h1>
      <p>Hinterlege eigene MP3-Aufnahmen oder offizielle Player von Insight Timer und gib sie für Mitglieder frei.</p>

      {message && <p className={styles.notice} role="status">{message}</p>}

      <section className={styles.profile} aria-labelledby="add-insight">
        <h2 id="add-insight">Insight Timer hinzufügen</h2>
        <p>Der Player bietet Hörproben. Öffne bei einzelnen Meditationen den Titel auf Insight Timer und kopiere auch die vollständige Adresse aus der Browserzeile.</p>
        <p><a href="https://insighttimer.com/publish" target="_blank" rel="noopener noreferrer">Insight Timer Publish-Tool öffnen</a></p>
        <form action={addInsightAudio.bind(null, crypto.randomUUID())}>
          <label>
            <span>Einbettungscode oder Widget-URL</span>
            <textarea name="embed" required rows={3} maxLength={INSIGHT_EMBED_LIMIT} />
          </label>
          <InsightSourceField />
          <DescriptionFields optionalTitle />
          <button type="submit" className={styles.primary}>Insight-Timer-Entwurf speichern</button>
        </form>
      </section>

      <section className={styles.profile} aria-labelledby="add-mp3">
        <h2 id="add-mp3">Eigene MP3 hochladen</h2>
        <p>Die hochgeladene Datei ist nach der Freigabe in voller Länge abspielbar.</p>
        <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
          <input type="hidden" name="id" value={crypto.randomUUID()} />
          <DescriptionFields />
          <Mp3FileField />
          <button type="submit" className={styles.primary}>MP3 als Entwurf speichern</button>
        </form>
      </section>

      <section className={styles.profile} aria-labelledby="audio-entries">
        <h2 id="audio-entries">Audioeinträge</h2>
        {entries === null ? (
          <p role="alert">Die Audioeinträge konnten nicht geladen werden.</p>
        ) : (
          <ul className={styles.materialCards}>
            {entries.map(entry => {
              const action = changeAudioEntry.bind(null, entry.id, entry.revision);
              const pendingUpload = entry.kind === 'mp3' && !entry.uploaded_at;
              return (
                <li key={entry.id} id={`audio-${entry.id}`} className={styles.card}>
                  <div className={styles.materialHeader}>
                    <h3>{entry.title}</h3>
                    <span className={styles.materialStatus}>{pendingUpload ? 'Datei fehlt' : entry.visible ? 'Sichtbar' : 'Ausgeblendet'}</span>
                  </div>
                  <p>{entry.kind === 'insight' ? 'Insight Timer' : 'MP3'}{entry.author ? ` · ${entry.author}` : ''}</p>
                  {pendingUpload ? (
                    <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
                      <input type="hidden" name="id" value={entry.id} />
                      <input type="hidden" name="operation" value="retry" />
                      <Mp3FileField />
                      <button type="submit" className={styles.secondary}>Upload fortsetzen</button>
                    </form>
                  ) : <details className={styles.savedPreview}>
                    <summary>Player testen</summary>
                    <AudioEntryPlayer entry={entry} preview />
                  </details>}
                  <details className={styles.savedPreview}>
                    <summary>Angaben bearbeiten</summary>
                    <form action={action}>
                      <input type="hidden" name="operation" value="save" />
                      <DescriptionFields entry={entry} />
                      {entry.kind === 'insight' && <InsightSourceField value={entry.source_url} />}
                      <button type="submit" className={styles.secondary}>Angaben speichern</button>
                    </form>
                  </details>
                  {!pendingUpload && <form action={action}>
                    <input type="hidden" name="operation" value={entry.visible ? 'hide' : 'show'} />
                    <button type="submit" className={styles.secondary} aria-label={`${entry.title} ${entry.visible ? 'ausblenden' : 'freigeben'}`}>
                      {entry.visible ? 'Ausblenden' : 'In Audiothek anzeigen'}
                    </button>
                  </form>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
