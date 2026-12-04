import { compassScore, questionOptions, visibleQuestions, type CompassAnswers, type CompassDefinition } from './compass-definition';

const maxResults = 12;

export type CompassSnapshot = {
  themes: [number,number][];
  goals: number[];
  suggestions: number[];
};

export function calculateCompassResult(definition: CompassDefinition, raw: unknown): CompassSnapshot | null {
  if (typeof raw !== 'string' || raw.length > 16000) return null;
  let parsed: unknown;
  try { parsed=JSON.parse(raw); } catch { return null; }
  if (!parsed || typeof parsed!=='object' || Array.isArray(parsed)) return null;

  const responses=parsed as Record<string,unknown>;
  const answers: CompassAnswers=Object.create(null);
  for (const question of definition.questions) {
    const requested=responses[question.id];
    if (question.kind==='text' || !Array.isArray(requested)) continue;
    const selected=questionOptions(question,definition.goals)
      .filter(choice=>requested.includes(choice.id)).map(choice=>choice.id);
    answers[question.id]=question.kind==='multiple'||question.kind==='goals'?selected:selected.slice(0,1);
  }

  const questions=visibleQuestions(definition,answers);
  if (questions.some(q=>q.required && q.kind!=='text' && !answers[q.id]?.length)) return null;
  const {scores}=compassScore(definition,answers);
  const chosen=new Set(questions.filter(q=>q.kind==='goals').flatMap(q=>answers[q.id]??[]));
  const themes: [number,number][]=[];
  const goals: number[]=[];
  const suggestions: number[]=[];
  definition.themes.forEach((theme,index)=>{
    const score=scores.get(theme.id)??0;
    if (theme.enabled && score>0) themes.push([index,score]);
  });
  definition.goals.forEach((goal,index)=>{
    if (!goal.enabled) return;
    if (chosen.has(goal.id)) goals.push(index);
    else if ((scores.get(goal.topicId)??0)>0) suggestions.push(index);
  });
  return {
    themes:themes.sort((a,b)=>b[1]-a[1]).slice(0,maxResults),
    goals:goals.slice(0,maxResults),suggestions:suggestions.slice(0,maxResults)
  };
}

export function readCompassSnapshot(value: unknown): CompassSnapshot | null {
  if (!value||typeof value!=='object'||Array.isArray(value)) return null;
  const test=value as Partial<CompassSnapshot>;
  const entryIndex=(index: unknown): index is number=>typeof index==='number'&&Number.isSafeInteger(index)&&index>=0;
  const indices=(items: unknown): items is number[]=>Array.isArray(items)&&items.length<=maxResults&&items.every(entryIndex);
  if (!Array.isArray(test.themes)||test.themes.length>maxResults
    || !test.themes.every(item=>Array.isArray(item)&&item.length===2&&entryIndex(item[0])
      && typeof item[1]==='number'&&Number.isSafeInteger(item[1])&&item[1]>0)
    || !indices(test.goals)||!indices(test.suggestions)) return null;
  return {themes:test.themes,goals:test.goals,suggestions:test.suggestions};
}

export function summarizeCompassResult(definition: CompassDefinition, snapshot: CompassSnapshot) {
  if (snapshot.themes.some(([index])=>!definition.themes[index]?.enabled)
    || [...snapshot.goals,...snapshot.suggestions].some(index=>!definition.goals[index]?.enabled)) return null;
  return {
    title:definition.title,
    themes:snapshot.themes.map(([index,score])=>({title:definition.themes[index].title,score})),
    goals:snapshot.goals.map(index=>definition.goals[index].title.trim()),
    suggestedGoals:snapshot.suggestions.map(index=>definition.goals[index].title.trim())
  };
}
