'use client';

import { MemberNavigation } from '../../../../../components/navigation/MemberNavigation';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { LessonNotePage } from '../../../../../lib/runa-lesson-notes';
import styles from '../../../members.module.css';
import { deleteLessonNote, exportLessonNotes, findLessonNotes } from '../lesson-note-actions';

const dateFormatter = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });

export default function LessonNotesArchive({ initial }: { initial: LessonNotePage }) {
  const [page, setPage] = useState(initial);
  const [pending, setPending] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [downloading, startDownload] = useTransition();
  const { rows, search, after, next } = page;

  async function searchAction(form: FormData) {
    setPending(true);
    setSearchError('');
    setDownloadError('');
    try {
      setPage(await findLessonNotes(form));
    } catch {
      setSearchError('Die Suche konnte gerade nicht ausgeführt werden.');
    } finally {
      setPending(false);
    }
  }

  function download() {
    setDownloadError('');
    startDownload(async () => {
      try {
        const result = await exportLessonNotes(search.term, search.field);
        if (result.error || !result.text) {
          setDownloadError(result.error ?? 'Der Download ist vorübergehend nicht verfügbar.');
          return;
        }
        const url = URL.createObjectURL(new Blob([result.text], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'runa-meine-notizen.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch {
        setDownloadError('Der Download ist vorübergehend nicht verfügbar.');
      }
    });
  }

  return <>
    <form action={searchAction} className={`${styles.materialActions} ${styles.learningDownloadsFilter}`}
      key={`${search.field}:${search.term}`}>
      <label>Notizen suchen
        <input type="search" name="suche" maxLength={120} defaultValue={search.term} />
      </label>
      <label>Suche in
        <select name="feld" defaultValue={search.field}>
          <option value="notiz">Notiztext</option>
          <option value="kurs">Kurstitel</option>
          <option value="lektion">Lektionstitel</option>
        </select>
      </label>
      <button type="submit" className={styles.secondary} disabled={pending}>Suchen</button>
    </form>
    <div className={styles.materialActions}>
      {search.term && <form action={searchAction}>
        <button type="submit" className={styles.secondary} disabled={pending}>Suche zurücksetzen</button>
      </form>}
      {rows?.length ? <button type="button" className={styles.secondary} disabled={pending || downloading} onClick={download}>
        {downloading ? 'Download wird vorbereitet …' : search.term ? 'Gefundene Notizen herunterladen' : 'Alle Notizen herunterladen'}
      </button> : null}
    </div>
    {searchError && <p role="alert">{searchError}</p>}
    {downloadError && <p role="alert">{downloadError}</p>}
    {rows === null ? <p role="alert">Deine Notizen konnten gerade nicht geladen werden.</p> : rows.length > 0 ? (
      <ul className={styles.materialCards}>{rows.map(row => <li key={row.id} className={styles.card}>
        <p>{row.course_title}</p>
        <h2>{row.lesson_title}</h2>
        <p>Gespeichert am {dateFormatter.format(new Date(row.updated_at))}</p>
        <details>
          <summary>Notiz lesen</summary>
          <p className={styles.materialText}>{row.note}</p>
          <Link href={`/mitglieder/kursmaterial/${row.slug}?lektion=${row.lesson_id}#lektionsnotiz`} prefetch={false}>Lektion öffnen</Link>
        </details>
        <details className={styles.savedPreview}>
          <summary>Notiz löschen</summary>
          <form action={deleteLessonNote.bind(null, row.id, row.revision)}>
            <button type="submit" className={styles.secondary}>Notiz endgültig löschen</button>
          </form>
        </details>
      </li>)}</ul>
    ) : <p>{after ? 'Keine weiteren Notizen.' : search.term ? 'Keine Notizen für diese Suche gefunden.'
      : 'Du hast noch keine Lektionsnotizen gespeichert.'}</p>}
    {(after || next) && <MemberNavigation aria-label="Notizseiten">
      <form action={searchAction} className={styles.materialActions}>
        <input type="hidden" name="suche" value={search.term} />
        <input type="hidden" name="feld" value={search.field} />
        {after && <button type="submit" className={styles.secondary} disabled={pending}>Erste Seite</button>}
        {next && <button type="submit" name="nach" value={next} className={styles.secondary} disabled={pending}>Weitere Notizen</button>}
      </form>
    </MemberNavigation>}
  </>;
}
