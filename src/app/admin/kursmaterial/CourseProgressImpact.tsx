import { courseLessonProgressImpact } from '../../../lib/course-lesson-progress-review';
import styles from '../../mitglieder/members.module.css';

export default function CourseProgressImpact({ previous, current }: { previous: unknown; current: unknown }) {
  const { added, changed, removed, retained } = courseLessonProgressImpact(previous, current);
  const affected = added.length + changed.length + removed.length;
  if (affected + retained === 0) return null;
  const groups = [
    { label: 'Neu', lessons: added },
    { label: 'Geändert', lessons: changed },
    { label: 'Entfernt', lessons: removed }
  ];

  return <details className={styles.savedPreview} open={changed.length > 0 || removed.length > 0 ? true : undefined}>
    <summary>Auswirkungen auf Lektionsabschlüsse</summary>
    <p>{retained} unveränderte · {added.length} neue · {changed.length} geänderte · {removed.length} entfernte Lektionen</p>
    {retained > 0 && <p>Abschlussmarkierungen für unveränderte Lektionen gelten weiter, auch wenn diese verschoben wurden.</p>}
    {changed.length > 0 && <p>Wer eine geänderte Lektion bereits in der bisherigen Fassung abgeschlossen hat, muss sie in der neuen Fassung erneut als abgeschlossen markieren.</p>}
    {removed.length > 0 && <p>Entfernte Lektionen fallen aus der Fortschrittsanzeige.</p>}
    {groups.map(({ label, lessons }) => lessons.length > 0 && <div key={label}>
      <p><strong>{label} · {lessons.length}</strong></p>
      <ul>{lessons.map(({ id, title }) => <li key={id}>{title}</li>)}</ul>
    </div>)}
  </details>;
}
