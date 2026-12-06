import { readCompassAlignment, type CompassAlignment } from './compass-alignment';

export const questionKinds = {
  single: 'Einzelauswahl', multiple: 'Mehrfachauswahl', scale: 'Bewertungsskala',
  binary: 'Ja / Nein', text: 'Freitext', image: 'Bildauswahl', goals: 'Persönliche Ziele'
} as const;
export type QuestionKind = keyof typeof questionKinds;
export type CompassChoice = { id: string; label: string; topicId: string; points: number; image: string };
export type CompassCondition = { questionId: string; choiceId: string };
export type CompassQuestion = {
  id: string; title: string; kind: QuestionKind; enabled: boolean; required: boolean;
  topicId: string; choices: CompassChoice[]; when: CompassCondition | null;
};
export type CompassTheme = { id: string; title: string; description: string; prompt: string; image: string; enabled: boolean };
export type CompassGoal = { id: string; title: string; topicId: string; enabled: boolean };
export const recommendationKinds = {
  page:'Veröffentlichte Webseite',offer:'Coaching- oder Workshopangebot',
  course:'Kurs oder Lernmaterial',workbook:'Digitales Arbeitsbuch',audio:'Meditation',package:'Mitgliedschaftspaket'
} as const;
export type CompassRecommendation = {
  id: string; label: string; text: string; kind: keyof typeof recommendationKinds; reference: string; enabled: boolean;
  topicId: string; minimum: number; priority: number; when?: CompassCondition | null;
};
export type CompassDefinition = {
  title: string; subtitle: string; intro: string; closing: string; image: string; button: string; resultLimit: number;
  homeAlignment?: CompassAlignment;
  questions: CompassQuestion[]; themes: CompassTheme[]; goals: CompassGoal[]; recommendations: CompassRecommendation[];
};
export type CompassAnswers = Record<string, string[]>;
export type CompassDestination = { href: string; label: string; price?: string; unlocked?: boolean };

export const primaryCompass = 'natur-kompass';
export const compassSlugValid = (x: unknown): x is string => typeof x === 'string' && x.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(x);

export function compassHref(slug: string) {
  return slug===primaryCompass ? '/natur-kompass' : '/natur-kompass/'+slug;
}


const isText = (v: unknown, limit: number) => typeof v === 'string' && v.length <= limit;
const isObject = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumber = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isId = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(v);
export const isLocalPath = (v: unknown): v is string => typeof v === 'string'
  && v.length <= 420 && /^\/(?!\/)[^\\\s\u0000-\u001f]*$/u.test(v);
const imagePath = (v: unknown) => v === '' || (isLocalPath(v) && /\.(avif|gif|jpe?g|png|webp)$/i.test(v));
const unique = (items: { id: string }[]) => new Set(items.map(item => item.id)).size === items.length;

export function readCompass(value: unknown): CompassDefinition | null {
  if (!isObject(value)) return null;
  const d = value as CompassDefinition;
  if ((d.homeAlignment !== undefined && !readCompassAlignment(d.homeAlignment)) || !isText(d.title,120) || !d.title.trim() || !isText(d.subtitle,180) || !isText(d.intro,4000)
    || !isText(d.closing,1800) || !isText(d.button,65) || !imagePath(d.image) || !isNumber(d.resultLimit,1,12)
    || !Array.isArray(d.themes) || !Array.isArray(d.goals) || !Array.isArray(d.questions) || !Array.isArray(d.recommendations)) return null;
  if (!d.themes.every(t=>isObject(t) && isId(t.id) && isText(t.title,160) && isText(t.description,2000)
    && isText(t.prompt,1600) && typeof t.enabled==='boolean' && imagePath(t.image)) || !unique(d.themes)) return null;
  const validTopic=(id: unknown)=>id==='' || d.themes.some(theme=>theme.id===id);
  if (!d.goals.every(g=>isObject(g) && isId(g.id) && isText(g.title,160) && validTopic(g.topicId)
    && typeof g.enabled==='boolean') || !unique(d.goals)) return null;
  if (!d.questions.every(q=>isObject(q) && isId(q.id) && isText(q.title,240) && typeof q.kind==='string' && Object.hasOwn(questionKinds,q.kind)
    && typeof q.enabled==='boolean' && typeof q.required==='boolean' && validTopic(q.topicId) && Array.isArray(q.choices)
    && q.choices.every(c=>isObject(c) && isId(c.id) && isText(c.label,240) && validTopic(c.topicId)
      && isNumber(c.points,-20,20) && imagePath(c.image)) && unique(q.choices)) || !unique(d.questions)) return null;
  const validCondition=(rule: CompassCondition | null | undefined, prior: CompassQuestion[]) => rule == null || (
    isObject(rule) && isId(rule.questionId) && isId(rule.choiceId)
    && prior.some(q=>q.id===rule.questionId && questionOptions(q,d.goals).some(c=>c.id===rule.choiceId))
  );
  if (!d.questions.every((q,i)=>validCondition(q.when,d.questions.slice(0,i)))) return null;
  if (!d.recommendations.every(r=>isObject(r) && isId(r.id) && isText(r.label,120) && isText(r.text,1600)
    && typeof r.kind==='string' && Object.hasOwn(recommendationKinds,r.kind)
    && (r.reference==='' || (r.kind==='page' ? isLocalPath(r.reference) : compassSlugValid(r.reference)))
    && typeof r.enabled==='boolean' && validTopic(r.topicId) && isNumber(r.minimum,0,3000)
    && isNumber(r.priority,0,1000) && validCondition(r.when,d.questions)) || !unique(d.recommendations)) return null;
  return d;
}

export function questionOptions(question: CompassQuestion, goals: CompassGoal[]): CompassChoice[] {
  if (question.kind==='goals') return goals.filter(goal=>goal.enabled).map(goal=>({
    id:goal.id,label:goal.title,topicId:goal.topicId,points:1,image:''
  }));
  if (question.kind==='scale') return [1,2,3,4,5].map(points=>({
    id:String(points),label:String(points),topicId:question.topicId,points,image:''
  }));
  return question.kind==='text' ? [] : question.choices;
}

export function visibleQuestions(definition: CompassDefinition, answers: CompassAnswers) {
  const eligible = new Set<string>();
  return definition.questions.filter(question=>{
    const rule=question.when;
    const visible=question.enabled && (!rule || (eligible.has(rule.questionId) && answers[rule.questionId]?.includes(rule.choiceId)));
    if (visible) eligible.add(question.id);
    return visible;
  });
}

export function compassScore(definition: CompassDefinition, answers: CompassAnswers) {
  const questions=visibleQuestions(definition,answers);
  const used=new Set(questions.map(q=>q.id));
  const scores=new Map(definition.themes.filter(t=>t.enabled).map(t=>[t.id,0]));
  for (const q of questions) {
    for (const choice of questionOptions(q,definition.goals)) {
      if (scores.has(choice.topicId) && answers[q.id]?.includes(choice.id)) {
        scores.set(choice.topicId,(scores.get(choice.topicId)??0)+choice.points);
      }
    }
  }
  const recommendations=definition.recommendations.filter(r=>r.enabled
    && (!r.topicId || (scores.has(r.topicId) && (scores.get(r.topicId)??0)>=r.minimum))
    && (!r.when || (used.has(r.when.questionId) && answers[r.when.questionId]?.includes(r.when.choiceId)))
  ).sort((a,b)=>b.priority-a.priority);
  return { scores, recommendations };
}

export function compassCanPublish(d: CompassDefinition) {
  const themes=d.themes.filter(t=>t.enabled);
  const questions=d.questions.filter(q=>q.enabled);
  return themes.length>0 && themes.every(t=>t.title.trim() && t.description.trim())
    && questions.some(q=>!q.when) && questions.every(q=>{
      const options=questionOptions(q,d.goals);
      return q.title.trim() && (q.kind==='text' || (options.length>=2 && options.every(c=>c.label.trim()
        && (q.kind!=='image' || Boolean(c.image)))));
    });
}
