import type { Metadata } from 'next';
import Link from 'next/link';
import { audioLibraryHref, readAudioFilters, type AudioSearch } from '../../../lib/audio-admin-filters';

import AudioEntryPlayer from '../../../components/AudioEntryPlayer';
import {
  AUDIO_UPLOAD_LIMIT,
  INSIGHT_EMBED_LIMIT,
  listManagedAudio,
  listAudioCategories,
  listAudioEntitlements,
  requireAudioAdmin
} from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import { addInsightAudio, changeAudioEntry, manageAudioCategory, manageAudioEntitlement, manageAudioEntry } from './actions';
import { audioDurationLabel } from '../../../lib/meditation-format';
import { formatZurichLocalTime } from '../../../lib/zurich-local-time';
import MicrophoneRecorder from './MicrophoneRecorder';
import DescriptionFields from './DescriptionFields';
import EntryActions from './EntryActions';
import LibraryFilters from './LibraryFilters';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Meditationsbibliothek verwalten | RUNA NATURA',
  robots: { index: false, follow: false }
};

const messages = new Map([
  ['archiviert', 'Die Meditation wurde archiviert.'],
  ['in-papierkorb', 'Die Meditation wurde in den Papierkorb verschoben.'],
  ['wiederhergestellt', 'Die Meditation wurde als Entwurf wiederhergestellt.'],
  ['dupliziert', 'Die Kopie der Meditation wurde als Entwurf gespeichert.'],
  ['bild-entfernt', 'Das Titelbild wurde aus der Meditation entfernt.'],
  ['entwurf', 'Der Audioeintrag wurde als Entwurf gespeichert.'],
  ['geplant', 'Die Meditation ist zur gewählten Zeit für Mitglieder verfügbar.'],
  ['kategorie', 'Die Kategorien wurden aktualisiert.'],
  ['kategorie-doppelt', 'Eine Kategorie mit diesem Namen besteht bereits.'],
  ['zugriff', 'Die Freischaltung wurde aktualisiert.'],
  ['mitglied-fehlt', 'Das Mitglied oder die passende Freischaltung wurde nicht gefunden.'],
  ['bild-groesse', 'Das Titelbild darf höchstens 2 MB gross sein.'],
  ['bild-ungueltig', 'Wähle ein Titelbild als JPG, PNG oder WebP.'],
  ['klang-lizenz', 'Prüfe die Lizenz und die Freigabe für die gewählte Zugangsart in der Klangbibliothek.'],
  ['gespeichert', 'Der Audioeintrag wurde aktualisiert.'],
  ['sichtbar', 'Der Audioeintrag ist in der Audiothek für Mitglieder sichtbar.'],
  ['verborgen', 'Der Audioeintrag wurde in der Audiothek ausgeblendet.'],
  ['widget', 'Prüfe den iframe-Code aus dem Insight Timer Publish-Tool und den Titel.'],
  ['quelle', 'Öffne denselben Inhalt auf Insight Timer und kopiere die vollständige Adresse aus der Browserzeile.'],
  ['titellink', 'Hinterlege unter «Meditation bearbeiten» den Direktlink zur Meditation, bevor du sie freigibst.'],
  ['upload-groesse', 'Die Audiodatei ist grösser als 40 MB.'],
  ['upload-ungueltig', 'Prüfe den Titel und die ausgewählte Audiodatei.'],
  ['upload-andere-datei', 'Wähle zum Fortsetzen dieselbe Audiodatei wie beim ersten Upload.'],
  ['upload-fortsetzen', 'Der Entwurf ist gespeichert. Wähle die Audiodatei erneut, um den Upload abzuschliessen.'],
  ['konflikt', 'Der Audioeintrag wurde zwischenzeitlich geändert. Prüfe den aktuellen Stand.'],
  ['ungueltig', 'Überprüfe die Eingaben.'],
  ['fehler', 'Die Änderung konnte nicht bestätigt werden.']
]);

function InsightSourceField({ value }: { value?: string | null }) {
  return (
    <label>
      <span>Direktlink zum Inhalt auf Insight Timer</span>
      <input name="source" type="url" placeholder="https://insighttimer.com/…" maxLength={1600} defaultValue={value ?? ''} />
    </label>
  );
}

function AudioFileField() {
  return (
    <label>
      <span>Audiodatei (MP3, WAV, M4A oder WebM, bis {AUDIO_UPLOAD_LIMIT / (1024 * 1024)} MB)</span>
      <input type="file" name="audio" accept=".mp3,.wav,.m4a,.webm,audio/mpeg,audio/wav,audio/mp4,audio/webm" required />
    </label>
  );
}

export default async function AdminAudioPage({
  searchParams
}: {
  searchParams: Promise<AudioSearch>;
}) {
  const member = await requireAudioAdmin();
  const search = await searchParams;
  const { meldung } = search;
  const filters = readAudioFilters(search);
  const now = Date.now();
  const [listing, categories, entitlements] = await Promise.all([
    listManagedAudio(member, filters, now).catch(error => {
      console.error('[RUNA NATURA] Meditationsübersicht konnte nicht geladen werden', error);
      return null;
    }),
    listAudioCategories(member).catch(() => null), listAudioEntitlements(member, true).catch(() => null)
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <a href="/admin">Administration</a>
      <h1>Meditationsbibliothek</h1>
      <div className={styles.materialActions}>
        <Link href="/admin/audio/skripte">Meditationstexte verfassen</Link>
        <Link href="/admin/audio/klangbibliothek">Klangbibliothek</Link>
        <Link href="/admin/mitgliedschaften">Mitgliedschaftspakete verwalten</Link>
      </div>
      <p>Verwalte eigene Aufnahmen und Insight-Timer-Hörproben für den Mitgliederbereich.</p>

      {message && <p className={styles.notice} role="status">{message}</p>}

      <section className={styles.profile} aria-labelledby="audio-entries">
        <h2 id="audio-entries">Audioeinträge</h2>
        <LibraryFilters filters={filters} categories={categories ?? []} />
        {filters.view === 'papierkorb' && <p><Link href="/admin/audio/papierkorb">Papierkorb leeren und Löschprotokoll öffnen</Link></p>}
        {listing === null ? (
          <p role="alert">Die Audioeinträge konnten nicht geladen werden.</p>
        ) : listing.entries.length === 0 ? (
          <p>Für diese Auswahl gibt es keine Meditationen.</p>
        ) : (
          <ul className={styles.materialCards}>
            {listing.entries.map(entry => {
              const action = changeAudioEntry.bind(null, entry.id, entry.revision);
              const pendingUpload = entry.kind !== 'insight' && !entry.uploaded_at;
              const scheduled = entry.visible && entry.release_at && Date.parse(entry.release_at) > now;
              const active = entry.lifecycle === 'active';
              const state = entry.lifecycle === 'archived' ? 'Archiviert' : entry.lifecycle === 'trash' ? 'Im Papierkorb'
                : scheduled ? 'Geplant' : entry.visible ? 'Veröffentlicht' : 'Entwurf';
              const grants = entitlements?.filter(item => item.entry_id === entry.id);
              return (
                <li key={entry.id} id={`audio-${entry.id}`} className={styles.card}>
                  <div className={styles.materialHeader}>
                    <h3>{entry.title}</h3>
                    <span className={styles.materialStatus}>{state}</span>
                  </div>
                  <p>{entry.kind === 'insight' ? 'Insight Timer' : entry.kind.toUpperCase()}{entry.author ? ` · ${entry.author}` : ''}{entry.duration_seconds ? ` · ${audioDurationLabel(entry.duration_seconds)}` : ''}</p>
                  {scheduled && entry.release_at && <p>Freigabe am {formatZurichLocalTime(entry.release_at).replace('T', ' um ')} Uhr</p>}
                  {pendingUpload && <p>Audiodatei fehlt.</p>}
                  {active && pendingUpload && (
                    <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
                      <input type="hidden" name="id" value={entry.id} />
                      <input type="hidden" name="operation" value="retry" />
                      <AudioFileField />
                      <button type="submit" className={styles.secondary}>Upload fortsetzen</button>
                    </form>
                  )}
                  {!pendingUpload && <details className={styles.savedPreview}>
                    <summary>Audio anhören</summary>
                    <AudioEntryPlayer entry={entry} preview />
                  </details>}
                  {active && <>
                    {entry.kind !== 'insight' && !pendingUpload && (
                      <p><a href={`/admin/audio/${entry.id}/ton`}>Ton bearbeiten</a></p>
                    )}
                    <details className={styles.savedPreview}>
                      <summary>Meditation bearbeiten</summary>
                      <form action={action}>
                        <input type="hidden" name="operation" value="save" />
                        <DescriptionFields entry={entry} categories={categories ?? []} />
                        <label>
                          <span>Freigabe planen (Schweizer Zeit)</span>
                          <input name="releaseAt" type="datetime-local" defaultValue={entry.release_at ? formatZurichLocalTime(entry.release_at) : ''} />
                        </label>
                        {entry.kind !== 'insight' && (
                          <>
                            <label>
                              <span>Einzelpreis in CHF</span>
                              <input name="price" type="number" min="0" max="1000" step="0.01" defaultValue={entry.price_rappen / 100} />
                            </label>
                            <label className={styles.memberConsent}>
                              <input type="checkbox" name="packageOnly" defaultChecked={entry.package_only} />
                              <span>Ausschliesslich über ein Mitgliedschaftspaket anbieten</span>
                            </label>
                            <p>Für Paketexklusivität setze den Einzelpreis auf 0. Ohne exklusiven Paketzugang bedeutet 0 kostenlos für Mitglieder.</p>
                          </>
                        )}
                        {entry.kind === 'insight' && <InsightSourceField value={entry.source_url} />}
                        <button type="submit" className={styles.secondary}>Angaben speichern</button>
                      </form>
                    </details>
                    <details className={styles.savedPreview}>
                      <summary>Titelbild {entry.cover_key ? 'ersetzen' : 'hinzufügen'}</summary>
                      {entry.cover_key && <img className={styles.audioCoverPreview} src={`/mitglieder/audiothek/${entry.id}/titelbild?vorschau=1`} alt="" />}
                      <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
                        <input type="hidden" name="id" value={entry.id} />
                        <input type="hidden" name="revision" value={entry.revision} />
                        <input type="hidden" name="operation" value="cover" />
                        <label><span>JPG, PNG oder WebP (bis 2 MB)</span><input type="file" name="cover" required accept="image/jpeg,image/png,image/webp" /></label>
                        <button className={styles.secondary}>Titelbild speichern</button>
                      </form>
                      {entry.cover_key && (
                        <form action={manageAudioEntry.bind(null, entry.id, entry.revision, '')}>
                          <button type="submit" name="operation" value="remove-cover" className={styles.secondary}>Titelbild entfernen</button>
                        </form>
                      )}
                    </details>
                    {entry.kind !== 'insight' && !pendingUpload && (
                      <details className={styles.savedPreview}>
                        <summary>Audiodatei austauschen</summary>
                        <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
                          <input type="hidden" name="id" value={entry.id} />
                          <input type="hidden" name="revision" value={entry.revision} />
                          <input type="hidden" name="operation" value="replace" />
                          <AudioFileField />
                          <button className={styles.secondary}>Datei austauschen</button>
                        </form>
                      </details>
                    )}
                    {(entry.price_rappen > 0 || Boolean(grants?.length)) && (
                      <details className={styles.savedPreview}>
                        <summary>Freischaltungen</summary>
                        {entry.price_rappen > 0 && (
                          <form action={manageAudioEntitlement.bind(null, entry.id)}>
                            <input type="hidden" name="operation" value="grant" />
                            <label><span>E-Mail-Adresse des Mitglieds</span><input type="email" name="email" required maxLength={254} /></label>
                            <button className={styles.secondary}>Zugriff freischalten</button>
                          </form>
                        )}
                        {grants === undefined && <p role="alert">Freischaltungen konnten nicht geladen werden.</p>}
                        <ul className={styles.materialList}>
                          {grants?.map(grant => (
                            <li key={grant.email}>
                              <span>{grant.email}</span>
                              <form action={manageAudioEntitlement.bind(null, entry.id)}>
                                <input type="hidden" name="email" value={grant.email} />
                                <input type="hidden" name="operation" value="revoke" />
                                <button className={styles.secondary}>Entziehen</button>
                              </form>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {!pendingUpload && <form action={action}>
                      <input type="hidden" name="operation" value={entry.visible ? 'hide' : 'show'} />
                      <button type="submit" className={styles.secondary} aria-label={`${entry.title} ${entry.visible ? 'zurückziehen' : 'freigeben'}`}>
                        {entry.visible ? 'Veröffentlichung zurückziehen' : entry.release_at && Date.parse(entry.release_at) > now ? 'Veröffentlichung planen' : 'Veröffentlichen'}
                      </button>
                    </form>}
                  </>}
                  <EntryActions entry={entry} />
                </li>
              );
            })}
          </ul>
        )}
        {listing && (listing.pages > 1 || filters.page > 1) && (
          <nav aria-label="Ergebnisseiten" className={styles.materialActions}>
            {filters.page > 1 && <Link href={audioLibraryHref(filters, filters.view, Math.min(listing.pages, filters.page - 1))}>Vorherige Seite</Link>}
            {filters.page < listing.pages && <Link href={audioLibraryHref(filters, filters.view, filters.page + 1)}>Nächste Seite</Link>}
          </nav>
        )}
      </section>

      <section className={styles.profile} id="kategorien" aria-labelledby="categories-heading">
        <h2 id="categories-heading">Kategorien</h2>
        {categories === null ? <p role="alert">Kategorien konnten nicht geladen werden.</p> : (
          <>
            <form action={manageAudioCategory}>
              <input type="hidden" name="operation" value="create" />
              <label><span>Neue Kategorie</span><input name="name" maxLength={90} required /></label>
              <button type="submit" className={styles.secondary}>Kategorie hinzufügen</button>
            </form>
            <details className={styles.savedPreview}>
              <summary>Kategorien bearbeiten</summary>
              {categories.map(category => (
                <form action={manageAudioCategory} className={styles.materialActions} key={category.id}>
                  <input type="hidden" name="id" value={category.id} />
                  <label><span>Kategoriename</span><input name="name" defaultValue={category.name} maxLength={90} required /></label>
                  <div className={styles.materialActions}>
                    <button name="operation" value="rename" className={styles.secondary}>Umbenennen</button>
                    <button name="operation" value="delete" className={styles.secondary} formNoValidate>Entfernen</button>
                  </div>
                </form>
              ))}
            </details>
          </>
        )}
      </section>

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
          <DescriptionFields categories={categories ?? []} optionalTitle />
          <button type="submit" className={styles.primary}>Insight-Timer-Entwurf speichern</button>
        </form>
      </section>

      <section className={styles.profile} aria-labelledby="add-mp3">
        <h2 id="add-mp3">Eigene Meditation hochladen</h2>
        <p>Die hochgeladene Datei ist nach der Freigabe in voller Länge abspielbar.</p>
        <form method="post" action="/admin/audio/hochladen" encType="multipart/form-data">
          <input type="hidden" name="id" value={crypto.randomUUID()} />
          <DescriptionFields categories={categories ?? []} />
          <AudioFileField />
          <button type="submit" className={styles.primary}>Aufnahme als Entwurf speichern</button>
        </form>
      </section>

      <MicrophoneRecorder>
        <DescriptionFields categories={categories ?? []} />
      </MicrophoneRecorder>
    </section>
  );
}
