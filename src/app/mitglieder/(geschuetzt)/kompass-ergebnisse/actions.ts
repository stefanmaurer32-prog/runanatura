'use server';

import { redirect } from 'next/navigation';
import { compassScore, compassSlugValid, questionOptions, visibleQuestions, type CompassAnswers } from '../../../../lib/compass-definition';
import { getPublishedCompass } from '../../../../lib/runa-compass';
import { isAudioUuid } from '../../../../lib/runa-audio';
import { requireRunaMember } from '../../../../lib/runa-member';

const root='/mitglieder/kompass-ergebnisse';

export async function saveCompassResult(slug:string,revision:number,form:FormData) {
  const {supabase}=await requireRunaMember();
  const raw=form.get('answers');
  if (!compassSlugValid(slug) || typeof raw!=='string' || raw.length>16000) redirect(root+'?meldung=fehler');
  const compass=await getPublishedCompass(slug);
  if (!compass || compass.source_revision!==revision) redirect(root+'?meldung=konflikt');

  let input:unknown;
  try { input=JSON.parse(raw); } catch { redirect(root+'?meldung=fehler'); }
  if (!input || typeof input!=='object' || Array.isArray(input)) redirect(root+'?meldung=fehler');
  const definition=compass.definition;
  const responses=input as Record<string,unknown>;
  const answers:CompassAnswers={};
  for (const question of definition.questions) {
    const allowed=questionOptions(question,definition.goals);
    const requested=responses[question.id];
    if (question.kind==='text' || !Array.isArray(requested)) continue;
    const selected=allowed.filter(choice=>requested.includes(choice.id)).map(choice=>choice.id);
    answers[question.id]=question.kind==='multiple'||question.kind==='goals'?selected:selected.slice(0,1);
  }
  const questions=visibleQuestions(definition,answers);
  if (questions.some(q=>q.required && q.kind!=='text' && !answers[q.id]?.length)) redirect(root+'?meldung=fehler');
  const {scores}=compassScore(definition,answers);
  const goalIds=new Set(questions.filter(q=>q.kind==='goals').flatMap(q=>answers[q.id]??[]));
  const summary = {
    title:definition.title,
    themes:definition.themes.filter(theme=>theme.enabled && (scores.get(theme.id)??0)>0)
      .map(theme=>({title:theme.title,score:scores.get(theme.id)??0})).sort((a,b)=>b.score-a.score).slice(0,12),
    goals:definition.goals.filter(goal=>goal.enabled && goalIds.has(goal.id)).map(goal=>goal.title.trim()).slice(0,12),
    suggestedGoals:definition.goals.filter(goal=>goal.enabled && !goalIds.has(goal.id)
      && (scores.get(goal.topicId)??0)>0).map(goal=>goal.title.trim()).slice(0,12)
  };
  const {error}=await supabase.from('runa_compass_results').insert({slug,source_revision:revision,summary});
  redirect(root+'?meldung='+(error?'fehler':'gespeichert'));
}

export async function removeCompassResult(id:string) {
  const {supabase,user}=await requireRunaMember();
  if (!isAudioUuid(id)) redirect(root);
  const {error}=await supabase.from('runa_compass_results').delete().eq('id',id).eq('user_id',user.id);
  redirect(root+'?meldung='+(error?'fehler':'entfernt'));
}
