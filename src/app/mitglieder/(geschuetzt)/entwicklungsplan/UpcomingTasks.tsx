import Link from 'next/link';
import { developmentGoalTable, developmentPlanPath, developmentTaskTable, formatDevelopmentDate } from '../../../../lib/runa-development-plan';
import type { requireRunaMember } from '../../../../lib/runa-member';
import { calendarDateKey } from '../../../../lib/zurich-calendar';
import styles from '../../members.module.css';

type TaskDue = {
  id: string;
  goal_id: string;
  title: string;
  due_on: string;
  runa_development_goals: { title: string };
};

function TaskDates({ tasks, today }: { tasks: TaskDue[]; today: string }) {
  return (
    <ul className={styles.materialCards}>
      {tasks.map(task => {
        const path = `${developmentPlanPath}/${task.goal_id}`;
        return <li key={task.id} className={styles.card}>
          <strong><Link href={`${path}?aufgabeId=${encodeURIComponent(task.id)}#aufgabe-${task.id}`} prefetch={false}>
            {task.title}
          </Link></strong>
          <p><time dateTime={task.due_on}>{task.due_on === today ? 'Heute' : formatDevelopmentDate(task.due_on)}</time></p>
          <p><Link href={`${path}#aufgaben`} prefetch={false}>{task.runa_development_goals.title}</Link></p>
          <a href={`${path}/aufgaben/${task.id}/kalender`} download
            aria-label={`Kalenderdatei herunterladen · ${task.title}`}>Kalenderdatei herunterladen</a>
        </li>;
      })}
    </ul>
  );
}

export default async function UpcomingTasks({ member }: { member: Awaited<ReturnType<typeof requireRunaMember>> }) {
  const today = calendarDateKey(new Date());
  const { supabase, user } = member;
  const openTasks = () => supabase.from(developmentTaskTable)
    .select(`id,goal_id,title,due_on,${developmentGoalTable}!inner(title)`)
    .eq('user_id', user.id).eq('completed', false)
    .order('due_on').order('id').limit(5);
  const [overdue, upcoming] = await Promise.all([
    openTasks().lt('due_on', today),
    openTasks().gte('due_on', today)
  ]);

  const overdueTasks = (overdue.data ?? []) as unknown as TaskDue[];
  const upcomingTasks = (upcoming.data ?? []) as unknown as TaskDue[];
  const error = overdue.error || upcoming.error;
  if (!overdueTasks.length && !upcomingTasks.length && !error) return null;

  return <section className={styles.profile} aria-labelledby="development-task-dates">
    <h2 id="development-task-dates">Offene Aufgabentermine</h2>
    {error && <p role="status">Einige Aufgabentermine konnten gerade nicht geladen werden.</p>}
    {overdueTasks.length > 0 && <>
      <h3>Überfällig</h3>
      <TaskDates tasks={overdueTasks} today={today} />
    </>}
    {upcomingTasks.length > 0 && <>
      <h3>Nächste Termine</h3>
      <TaskDates tasks={upcomingTasks} today={today} />
    </>}
  </section>;
}
