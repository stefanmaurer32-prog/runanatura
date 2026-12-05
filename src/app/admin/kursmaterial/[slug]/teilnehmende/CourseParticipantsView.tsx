'use client';

import { useActionState } from 'react';
import type { ParticipantSearch } from '../../../../../lib/runa-course-participants';
import { calendarDateKey, formatCalendarDay } from '../../../../../lib/zurich-calendar';
import styles from '../../../../mitglieder/members.module.css';
import { searchParticipants } from './actions';

const accessLabels = {
  individual: 'Einzelfreischaltung',
  window: 'Befristeter Zugang',
  scheduled_window: 'Befristeter Zugang geplant',
  package: 'Mitgliedschaftspaket',
  scheduled_package: 'Mitgliedschaftspaket geplant'
};

export default function CourseParticipantsView({ slug, initial }: { slug: string; initial: ParticipantSearch }) {
  const [{ overview, filters }, action, pending] = useActionState(searchParticipants.bind(null, slug), initial);

  const chapters = new Map<number, NonNullable<typeof overview>['lessons']>();
  for (const lesson of overview?.lessons ?? []) {
    const chapter = chapters.get(lesson.chapter_position);
    if (chapter) chapter.push(lesson);
    else chapters.set(lesson.chapter_position, [lesson]);
  }

  return <>
    {overview && <>
      <h2>{overview.title}</h2>
      <p>Fassung {overview.version}. Die Übersicht enthält Mitglieder mit zugewiesenem Zugang oder bisherigen Lektionsabschlüssen.</p>
      {overview.starts_on && overview.starts_on > calendarDateKey(new Date()) &&
        <p>Gemeinsamer Start am {formatCalendarDay(overview.starts_on)}.</p>}
    </>}
    <form action={action}>
      <section className={styles.profile} aria-label="Teilnehmende filtern">
        <label>Name oder E-Mail suchen
          <input key={filters.search} type="search" name="suche" defaultValue={filters.search} maxLength={120} />
        </label>
        <div>
          <label htmlFor="course-participant-filter">Abschlussstatus</label>
          <select key={filters.state} id="course-participant-filter" name="status" defaultValue={filters.state}>
            <option value="alle">Alle</option>
            <option value="offen">Noch offen</option>
            <option value="abgeschlossen">Abgeschlossen</option>
          </select>
        </div>
        <div className={styles.materialActions}>
          <button className={styles.secondary} type="submit" disabled={pending}>Filtern</button>
          {(filters.search || filters.state !== 'alle') && <button className={styles.secondary}
            type="submit" name="filter-reset" value="yes" disabled={pending}>Filter zurücksetzen</button>}
        </div>
      </section>
      {pending && <p role="status">Die Teilnehmenden werden geladen.</p>}
      {overview ? <section className={styles.view} aria-labelledby="participant-results">
        <h2 id="participant-results">Teilnehmende ({overview.total})</h2>
        {overview.participants.length === 0 ? <p>Auf dieser Seite wurden keine Teilnehmenden für die Auswahl gefunden.</p> :
          <ul className={styles.materialCards}>
            {overview.participants.map(row => {
              const sources = row.sources.map(source => accessLabels[source]);
              if (overview.free) sources.push('Kostenlos für Mitglieder');
              const completed = new Set(row.completed_lessons);
              return <li className={styles.card} key={row.email}>
                <h3 className={styles.materialText}>{row.name || row.email}</h3>
                {row.name && <p className={styles.materialText}>{row.email}</p>}
                <p>{row.completed} von {overview.lesson_count} Lektionen abgeschlossen</p>
                <p>{sources.length ? sources.join(' · ') : 'Keine aktuelle oder geplante Einzelfreischaltung oder Paketzuordnung'}</p>
                {chapters.size > 0 && <details className={styles.savedPreview} name="participant-progress">
                  <summary>Lektionsfortschritt ansehen</summary>
                  {[...chapters.values()].map(chapter => <div key={chapter[0].chapter_position}>
                    <h4 className={styles.materialText}>{chapter[0].chapter}</h4>
                    <ul className={styles.materialList}>
                      {chapter.map(lesson => <li key={lesson.id}>
                        <span className={styles.materialText}>{lesson.title}</span>
                        <strong>{completed.has(lesson.id) ? 'Abgeschlossen' : 'Offen'}</strong>
                      </li>)}
                    </ul>
                  </div>)}
                </details>}
              </li>;
            })}
          </ul>}
        {(filters.page > 1 || filters.page * 20 < overview.total) && <nav className={styles.materialActions} aria-label="Seiten">
          {filters.page > 1 && <button className={styles.secondary} type="submit"
            name="seite" value={filters.page - 1} disabled={pending}>Vorherige Seite</button>}
          {filters.page * 20 < overview.total && <button className={styles.secondary} type="submit"
            name="seite" value={filters.page + 1} disabled={pending}>Nächste Seite</button>}
        </nav>}
      </section> : <p role="alert">Die Teilnehmendenübersicht konnte gerade nicht geladen werden.</p>}
    </form>
  </>;
}
