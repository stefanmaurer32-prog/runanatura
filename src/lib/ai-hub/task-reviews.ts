import 'server-only';

import type { requireAdminSectionUser } from '../admin-section-user';
import { agentsFor, catalogue, permitted, type HubConfig } from './config';
import type { HubStore } from './store';
import type { Task } from './tasks';

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;
export const reviewPageSize = 8;

export const reviewFailures = {
  changed:'Aufgabe oder Agenteneinstellungen wurden während des Laufs geändert.',
  draft_failed:'Der erste Agent konnte keinen Vorschlag liefern.',
  review_failed:'Der zweite Agent konnte den Vorschlag nicht prüfen.',
  draft_limit:'Das Aufruflimit des ersten Agenten oder seines Anbieters ist erreicht.',
  review_limit:'Das Aufruflimit des prüfenden Agenten oder seines Anbieters ist erreicht.',
  expired:'Der Lauf konnte innerhalb der vorgesehenen Zeit nicht abgeschlossen werden.'
} as const;
export type ReviewFailure = keyof typeof reviewFailures;

export const reviewMessages = {
  completed:'Vorschlag und Prüfung wurden in der Aufgabe gespeichert.',
  changed:'Die Aufgabe oder Agenteneinstellungen wurden geändert. Prüfe die aktuelle Fassung.',
  busy:'Für diese Aufgabe läuft bereits eine Agentenprüfung.',
  ineligible:'Wähle zwei verschiedene aktive Agenten mit freigegebenen lokalen Modellen.',
  draft_failed:'Der erste Agent konnte keinen Vorschlag liefern.',
  review_failed:'Die Prüfung ist fehlgeschlagen. Der Vorschlag bleibt in der Aufgabe sichtbar.',
  draft_limit:reviewFailures.draft_limit,
  review_limit:reviewFailures.review_limit+' Der Vorschlag bleibt in der Aufgabe sichtbar.',
  expired:'Der Lauf ist abgelaufen. Du kannst einen neuen Lauf starten.',
  unavailable:'Der Agentenlauf konnte gerade nicht abgeschlossen werden.'
} as const;

export type TaskReview = {
  id:string;task_revision:number;author_agent:string;reviewer_agent:string;status:'running'|'completed'|'failed';
  proposal:string|null;review:string|null;failure:ReviewFailure|null;started_at:string;expires_at:string;
};

type Reservation = {status:'started';id:string;deadline:string}|{status:'changed'|'ineligible'|'busy'|'unavailable'};

export function collaborationAgents(config: HubConfig) {
  const available = new Map(catalogue(config).filter(({provider,model})=>provider.kind==='local' &&
    permitted(provider,model,'confidential')).map(candidate=>[candidate.key,candidate]));
  return agentsFor(config).flatMap(agent=>{
    const candidate = agent.settings.enabled ? available.get(agent.settings.model) : undefined;
    return candidate ? [{id:agent.id,name:agent.settings.name,candidate}] : [];
  });
}

export function taskReferences(task: Task,proposal?: string) {
  return JSON.stringify({
    aufgabe:{ titel:task.title,beschreibung:task.details,zieldatum:task.due_on,prioritaet:task.priority },
    ...(proposal ? { vorschlag_des_ersten_agenten:proposal } : {})
  });
}

export async function listTaskReviews({supabase}: Admin,taskId: string,page: number) {
  const start = (page-1)*reviewPageSize;
  const {data,count,error} = await supabase.from('runa_ai_task_reviews')
    .select('id,task_revision,author_agent,reviewer_agent,status,proposal,review,failure,started_at,expires_at',{count:'exact'})
    .eq('task_id',taskId).order('started_at',{ascending:false}).order('id').range(start,start+reviewPageSize-1);
  if (error?.code==='PGRST103') return {rows:[],count:0};
  if (error) throw error;
  return {rows:(data??[]) as TaskReview[],count:count??0};
}

export async function reserveReview(db: HubStore,actor: string,task: Task,hubRevision: number,reviewer: string): Promise<Reservation> {
  const {data,error} = await db.rpc('runa_ai_start_task_review',{
    p_actor:actor,p_task:task.id,p_task_revision:task.revision,p_hub_revision:hubRevision,p_reviewer:reviewer
  });
  if (error) throw error;
  if (data?.status==='started' && typeof data.id==='string' && typeof data.deadline==='string' && Number.isFinite(Date.parse(data.deadline))) {
    return {status:'started',id:data.id,deadline:data.deadline};
  }
  if (data?.status==='changed'||data?.status==='ineligible'||data?.status==='busy') return {status:data.status};
  return {status:'unavailable'};
}

export async function finishReview(db: HubStore,actor: string,run: string,result: {
  failure?:ReviewFailure;proposal?:string;review?:string;
}): Promise<keyof typeof reviewMessages> {
  const {data,error} = await db.rpc('runa_ai_finish_task_review',{
    p_actor:actor,p_run:run,p_failure:result.failure??null,p_proposal:result.proposal??null,p_review:result.review??null
  });
  if (error) throw error;
  return typeof data==='string' && Object.hasOwn(reviewMessages,data) ? data as keyof typeof reviewMessages : 'unavailable';
}
