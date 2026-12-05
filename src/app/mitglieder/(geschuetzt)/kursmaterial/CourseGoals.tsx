import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentGoalTable, developmentPlanPath, formatDevelopmentDate, type DevelopmentGoal } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import { createLearningGoal } from '../entwicklungsplan/actions';
import GoalFields from '../entwicklungsplan/GoalFields';

export default async function CourseGoals({ slug, lessonId, message }: { slug: string; lessonId?: string; message?: string }) {
  const { supabase, user } = await requireRunaMember();
  const { data, error } = await supabase.from(developmentGoalTable).select('id,title,target_on')
    .eq('user_id', user.id).eq('learning_slug', slug).order('created_at', { ascending: false })
    .order('id', { ascending: false }).limit(5);
  const goals = (data ?? []) as Pick<DevelopmentGoal, 'id' | 'title' | 'target_on'>[];

  return (
    <section id="course-learning-goals" className={styles.profile} aria-labelledby="course-learning-goals-heading">
      <h2 id="course-learning-goals-heading">Persönliche Lernziele</h2>
      {error ? <p role="alert">Deine Lernziele konnten gerade nicht geladen werden.</p> : goals.length > 0 && (
        <ul className={styles.materialList}>
          {goals.map(goal => (
            <li key={goal.id}>
              <Link href={`${developmentPlanPath}/${goal.id}`}>{goal.title}</Link>
              {goal.target_on && <time dateTime={goal.target_on}>{formatDevelopmentDate(goal.target_on)}</time>}
            </li>
          ))}
        </ul>
      )}
      {message && <p className={styles.notice} role="status">{message}</p>}
      <details className={styles.savedPreview} open={lessonId ? true : undefined}>
        <summary>Lernziel erfassen</summary>
        <form action={createLearningGoal.bind(null, slug, crypto.randomUUID(), lessonId)}>
          <GoalFields />
          <button type="submit" className={styles.primary}>Lernziel hinzufügen</button>
        </form>
      </details>
      <Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
    </section>
  );
}
