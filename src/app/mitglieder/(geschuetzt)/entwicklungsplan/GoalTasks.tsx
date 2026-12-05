import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentPageSize, developmentPlanPath, developmentTaskTable, formatDevelopmentDate, taskFields,
  type DevelopmentTask } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import PlanPages from './PlanPages';
import { changeDevelopmentTask, createDevelopmentTask } from './task-actions';

const messages = new Map([
  ['angelegt', 'Die Aufgabe wurde hinzugefügt.'],
  ['bearbeiten', 'Die Aufgabe wurde aktualisiert.'],
  ['erledigen', 'Die Aufgabe ist erledigt.'],
  ['oeffnen', 'Die Aufgabe ist wieder offen.'],
  ['entfernen', 'Die Aufgabe wurde gelöscht.'],
  ['eingaben', 'Prüfe den Namen und den Termin der Aufgabe.'],
  ['konflikt', 'Die Aufgabe wurde zwischenzeitlich geändert. Prüfe die aktuelle Fassung.'],
  ['fehler', 'Die Aufgabe konnte nicht gespeichert werden.']
]);

function TaskFields({ task }: { task?: DevelopmentTask }) {
  return (
    <>
      <label>Aufgabe<input name="title" required maxLength={160} defaultValue={task?.title} /></label>
      <label>Termin (freiwillig)<input name="dueOn" type="date" min="1900-01-01" max="2199-12-31" defaultValue={task?.due_on ?? ''} /></label>
    </>
  );
}

export default async function GoalTasks({ goalId, page, status, focusTaskId }: {
  goalId: string; page: number; status?: string | string[]; focusTaskId?: string;
}) {
  const { supabase, user } = await requireRunaMember();
  const start = (page - 1) * developmentPageSize;
  const [{ data, count, error }, exportable, focused] = await Promise.all([
    supabase.from(developmentTaskTable).select(taskFields, { count: 'exact' })
      .eq('goal_id', goalId).eq('user_id', user.id)
      .order('completed').order('due_on', { nullsFirst: false }).order('created_at').order('id')
      .range(start, start + developmentPageSize - 1),
    supabase.from(developmentTaskTable).select('id')
      .eq('goal_id', goalId).eq('user_id', user.id).eq('completed', false).not('due_on', 'is', null).limit(1),
    focusTaskId ? supabase.from(developmentTaskTable).select(taskFields)
      .eq('id', focusTaskId).eq('goal_id', goalId).eq('user_id', user.id).maybeSingle() : null
  ]);
  const listed = (data ?? []) as DevelopmentTask[];
  const focusTask = focused?.data as DevelopmentTask | null | undefined;
  const tasks = focusTask ? [focusTask, ...listed.filter(task => task.id !== focusTask.id)] : listed;
  const message = typeof status === 'string' ? messages.get(status) : null;

  return (
    <section id="aufgaben" className={styles.profile} aria-labelledby="goal-tasks-heading">
      <h2 id="goal-tasks-heading">Meine Aufgaben</h2>
      {Boolean(exportable.data?.length) && <p>
        <a href={`${developmentPlanPath}/${goalId}/kalender`} download>Offene Aufgabentermine als Kalenderdatei herunterladen</a>
      </p>}
      {message && <p className={styles.notice} role="status">{message}</p>}
      <form action={createDevelopmentTask.bind(null, goalId, crypto.randomUUID())}>
        <TaskFields />
        <button type="submit" className={styles.primary}>Aufgabe hinzufügen</button>
      </form>
      {error && <p role="alert">Deine Aufgabenliste konnte nicht geladen werden.</p>}
      {focusTaskId && !tasks.some(task => task.id === focusTaskId) && (
        <p id={`aufgabe-${focusTaskId}`} role="status">Die verlinkte Aufgabe ist nicht verfügbar.</p>
      )}
      {tasks.length ? (
        <ul className={styles.materialCards}>
          {tasks.map(task => {
            const change = changeDevelopmentTask.bind(null, goalId, task.id, task.revision);
            const statusLabel = task.completed ? 'Aufgabe wieder öffnen' : 'Aufgabe abschliessen';
            return (
              <li key={task.id} id={`aufgabe-${task.id}`} className={styles.card}>
                <h3 className={styles.developmentTitle}>{task.title}</h3>
                {task.id === focusTaskId && <p className={styles.meditationMeta}>Ausgewählte Aufgabe</p>}
                <p>{task.completed ? 'Erledigt' : 'Offen'}{task.due_on && ` · Termin ${formatDevelopmentDate(task.due_on)}`}</p>
                {!task.completed && task.due_on && <p>
                  <a href={`${developmentPlanPath}/${goalId}/aufgaben/${task.id}/kalender`} download
                    aria-label={`Kalenderdatei herunterladen · ${task.title}`}>Kalenderdatei herunterladen</a>
                </p>}
                <form action={change}>
                  <button type="submit" name="operation" value={task.completed ? 'oeffnen' : 'erledigen'}
                    className={styles.secondary} aria-label={`${statusLabel} · ${task.title}`}>{statusLabel}</button>
                </form>
                <details className={styles.savedPreview}>
                  <summary>Aufgabe bearbeiten</summary>
                  <form action={change}>
                    <TaskFields task={task} />
                    <button type="submit" name="operation" value="bearbeiten" className={styles.secondary}>Aufgabe speichern</button>
                  </form>
                </details>
                <details className={styles.savedPreview}>
                  <summary>Aufgabe entfernen</summary>
                  <form action={change}>
                    <button type="submit" name="operation" value="entfernen" className={styles.secondary}>Aufgabe endgültig löschen</button>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      ) : !error && <p>{page === 1 ? 'Zu diesem Ziel sind noch keine Aufgaben erfasst.' : 'Auf dieser Seite gibt es keine Aufgaben.'}</p>}
      {!error && <PlanPages page={page} total={count ?? 0} path={`${developmentPlanPath}/${goalId}`}
        parameter="aufgabenSeite" anchor="#aufgaben" label="Aufgabenseiten" />}
    </section>
  );
}
