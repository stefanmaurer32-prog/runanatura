'use server';

import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentId, developmentPlanPath, developmentTaskTable, readDevelopmentTask } from '../../../../lib/runa-development-plan';

const taskPath = (goal: string, status: string) => `${developmentPlanPath}/${goal}?aufgabe=${status}#aufgaben`;

export async function createDevelopmentTask(goal: string, id: string, form: FormData) {
  const { supabase, user } = await requireRunaMember();
  if (!developmentId(goal)) redirect(developmentPlanPath);
  const task = readDevelopmentTask(form);
  if (!developmentId(id) || !task) redirect(taskPath(goal, 'eingaben'));

  const { data, error } = await supabase.from(developmentTaskTable)
    .upsert({ ...task, id, goal_id: goal }, { onConflict: 'id', ignoreDuplicates: true }).select('id').maybeSingle();
  if (error) redirect(taskPath(goal, 'fehler'));
  if (!data) {
    const previous = await supabase.from(developmentTaskTable).select('title,due_on')
      .eq('id', id).eq('goal_id', goal).eq('user_id', user.id).maybeSingle();
    if (!previous.data || previous.data.title !== task.title || previous.data.due_on !== task.due_on) {
      redirect(taskPath(goal, 'konflikt'));
    }
  }
  redirect(taskPath(goal, 'angelegt'));
}

export async function changeDevelopmentTask(goal: string, id: string, revision: number, form: FormData) {
  const { supabase, user } = await requireRunaMember();
  if (!developmentId(goal)) redirect(developmentPlanPath);
  if (!developmentId(id) || !Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) {
    redirect(taskPath(goal, 'konflikt'));
  }
  const operation = form.get('operation');
  if (operation !== 'bearbeiten' && operation !== 'erledigen' && operation !== 'oeffnen' && operation !== 'entfernen') {
    redirect(taskPath(goal, 'eingaben'));
  }

  const table = supabase.from(developmentTaskTable);
  const edit = operation === 'bearbeiten' ? readDevelopmentTask(form) : null;
  if (operation === 'bearbeiten' && !edit) redirect(taskPath(goal, 'eingaben'));
  const values = edit ?? { completed: operation === 'erledigen' };
  const query = operation === 'entfernen' ? table.delete() : table.update({ ...values, revision: revision + 1 });
  const { data, error } = await query.eq('id', id).eq('goal_id', goal).eq('user_id', user.id)
    .eq('revision', revision).select('id').maybeSingle();
  redirect(taskPath(goal, error ? 'fehler' : !data ? 'konflikt' : operation));
}
