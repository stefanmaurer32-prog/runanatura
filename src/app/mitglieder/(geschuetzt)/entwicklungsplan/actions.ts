'use server';

import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../lib/runa-member';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { compassPlanSuggestions, readCompassSummary } from '../../../../lib/compass-summary';
import { developmentCheckInTable, developmentGoalTable, developmentId, developmentPlanPath,
  readDevelopmentCheckIn, readDevelopmentGoal } from '../../../../lib/runa-development-plan';

const resultsPath = '/mitglieder/kompass-ergebnisse';
const goalPath = (id: string) => developmentPlanPath + '/' + id;

async function saveNewGoal(id: string, form: FormData, learningSlug?: string, lessonId?: string) {
  const { supabase,user } = await requireRunaMember();
  const origin = learningSlug ? `/mitglieder/kursmaterial/${learningSlug}` : developmentPlanPath;
  const failure = (message: string) => {
    const query = new URLSearchParams({ meldung: `${learningSlug ? 'lernziel-' : ''}${message}` });
    if (learningSlug && developmentId(lessonId)) query.set('lektion', lessonId);
    return `${origin}?${query}${learningSlug && lessonId ? '#course-learning-goals' : ''}`;
  };
  const goal = readDevelopmentGoal(form);
  if (!developmentId(id) || !goal) redirect(failure('eingaben'));
  const learningSource = learningSlug ? { learning_slug: learningSlug } : {};
  const { data,error } = await supabase.from(developmentGoalTable)
    .upsert({ ...goal,id,...learningSource }, { onConflict:'id',ignoreDuplicates:true }).select('id').maybeSingle();
  if (error) redirect(failure('fehler'));
  if (!data) {
    const previous = await supabase.from(developmentGoalTable).select('title,next_step,target_on,learning_slug')
      .eq('user_id',user.id).eq('id',id).maybeSingle();
    if (!previous.data || previous.data.title!==goal.title || previous.data.next_step!==goal.next_step
        || previous.data.target_on!==goal.target_on || (previous.data.learning_slug ?? undefined) !== learningSlug) {
      redirect(failure('formular'));
    }
  }
  redirect(goalPath(id) + '?meldung=angelegt');
}

export async function createDevelopmentGoal(id: string, form: FormData) {
  await saveNewGoal(id, form);
}

export async function createLearningGoal(slug: string, id: string, lessonId: string | undefined, form: FormData) {
  if (!isMaterialSlug(slug)) redirect('/mitglieder/kursmaterial');
  await saveNewGoal(id, form, slug, developmentId(lessonId) ? lessonId : undefined);
}

export async function importDevelopmentGoal(resultId: string, form: FormData) {
  const { supabase,user } = await requireRunaMember();
  const requested = form.get('suggestion');
  if (!developmentId(resultId) || typeof requested !== 'string' || !requested || requested.length > 160) {
    redirect(resultsPath + '?meldung=ziel-ungueltig');
  }

  const { data: result,error } = await supabase.from('runa_compass_results').select('summary')
    .eq('id',resultId).eq('user_id',user.id).maybeSingle();
  if (error) redirect(resultsPath + '?meldung=ziel-fehler');
  const summary = readCompassSummary(result?.summary);
  const title = summary ? compassPlanSuggestions(summary).flatMap(group=>group.titles).find(value=>value===requested) : null;
  if (!title) redirect(resultsPath + '?meldung=ziel-ungueltig');
  const stored = await supabase.from(developmentGoalTable)
    .upsert({ title, source_result_id:resultId, source_title:title },{
      onConflict:'user_id,source_result_id,source_title',ignoreDuplicates:true
    }).select('id').maybeSingle();
  if (stored.error) redirect(resultsPath + '?meldung=ziel-fehler');
  redirect(stored.data?.id ? goalPath(stored.data.id)+'?meldung=uebernommen' : developmentPlanPath+'?meldung=vorhanden');
}

export async function editDevelopmentGoal(id: string, revision: number, form: FormData) {
  const { supabase,user } = await requireRunaMember();
  if (!developmentId(id)) redirect(developmentPlanPath);
  const goal = readDevelopmentGoal(form);
  if (!goal || !Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) {
    redirect(goalPath(id) + '?meldung=eingaben');
  }
  const { data,error } = await supabase.from(developmentGoalTable)
    .update({ ...goal,revision:revision+1 }).eq('user_id',user.id).eq('id',id).eq('revision',revision).select('id').maybeSingle();
  redirect(goalPath(id) + '?meldung=' + (error?'fehler':data?'gespeichert':'konflikt'));
}

export async function recordDevelopmentProgress(goal: string, id: string, form: FormData) {
  const { supabase,user } = await requireRunaMember();
  if (!developmentId(goal)) redirect(developmentPlanPath);
  const checkIn = readDevelopmentCheckIn(form);
  if (!developmentId(id) || !checkIn) redirect(goalPath(goal) + '?meldung=fortschritt-ungueltig');
  const { data,error } = await supabase.from(developmentCheckInTable)
    .upsert({ ...checkIn,id,goal_id:goal }, { onConflict:'id',ignoreDuplicates:true }).select('id').maybeSingle();
  if (error) redirect(goalPath(goal) + '?meldung=fehler');
  if (!data) {
    const previous = await supabase.from(developmentCheckInTable).select('recorded_on,progress,note')
      .eq('user_id',user.id).eq('goal_id',goal).eq('id',id).maybeSingle();
    if (!previous.data || previous.data.recorded_on!==checkIn.recorded_on || previous.data.progress!==checkIn.progress
        || previous.data.note!==checkIn.note) redirect(goalPath(goal) + '?meldung=formular');
  }
  redirect(goalPath(goal) + '?meldung=fortschritt');
}

export async function removeDevelopmentProgress(goal: string,id: string) {
  const { supabase,user } = await requireRunaMember();
  if (!developmentId(goal) || !developmentId(id)) redirect(developmentPlanPath);
  const { error } = await supabase.from(developmentCheckInTable).delete().eq('user_id',user.id).eq('goal_id',goal).eq('id',id);
  redirect(goalPath(goal) + '?meldung=' + (error?'fehler':'fortschritt-entfernt'));
}

export async function removeDevelopmentGoal(id: string) {
  const { supabase,user } = await requireRunaMember();
  if (!developmentId(id)) redirect(developmentPlanPath);
  const { error } = await supabase.from(developmentGoalTable).delete().eq('user_id',user.id).eq('id',id);
  redirect(error ? goalPath(id)+'?meldung=fehler' : developmentPlanPath+'?meldung=entfernt');
}
