import 'server-only';

import { agentProfiles,hubPath,providerId,workspace,type Classification,type ProviderKind,type Run } from './config';
import type { HubStore } from './store';

export const runLogPath = hubPath+'/aufrufe';

export const runOperations = {
  routing:'Modellauswahl',
  comparison:'Parallelvergleich',
  knowledge:'Unternehmenswissen',
  analyst:'Business-Analyst',
  task_draft:'Agentenvorschlag',
  task_review:'Agentenprüfung'
} as const;
export type RunOperation = keyof typeof runOperations;
export type RunContext = {
  operation:RunOperation;
  groupId:string;
  attempt:number;
};

type RunMetadata = {
  operation:RunOperation;agent_id:string|null;data_level:Classification;provider_kind:ProviderKind;
  external_approved:boolean;group_id:string;attempt:number;
};

export type RunRecord = Omit<Run,'created_at'> & RunMetadata;
type LogEntry = Run & {id:string} & {[K in keyof RunMetadata]:RunMetadata[K]|null};

const pageSize = 25;
const outcomes = {success:'Antwort erhalten',failure:'Fehlgeschlagen'} as const;
type Outcome = keyof typeof outcomes;

type QueryParams = Record<string,string|string[]|undefined>;

export function runLogFilters(params: QueryParams) {
  const text = (key:string,max=120)=>typeof params[key]==='string' ? params[key].trim().slice(0,max) : '';
  const operation = text('art');
  const outcome = text('ergebnis');
  const agent = text('agent');
  const group = text('lauf');
  const page = text('seite');
  return {
    provider:text('anbieter'),model:text('modell',180),
    operation:Object.hasOwn(runOperations,operation) ? operation as RunOperation : '',
    outcome:Object.hasOwn(outcomes,outcome) ? outcome as Outcome : '',
    agent:agentProfiles.some(([id])=>id===agent) ? agent : '',
    group:providerId(group) ? group : '',
    page:/^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1
  };
}

type Filters = ReturnType<typeof runLogFilters>;

export function runPageHref(filters: Filters,page: number) {
  const query = new URLSearchParams();
  const entries = {
    anbieter:filters.provider,modell:filters.model,art:filters.operation,ergebnis:filters.outcome,
    agent:filters.agent,lauf:filters.group,seite:page>1 ? String(page) : ''
  };
  for (const [key,value] of Object.entries(entries)) if (value) query.set(key,value);
  return query.size ? runLogPath+'?'+query : runLogPath;
}

const contains = (text:string)=>'%'+text.replace(/[\\%_]/g,'\\$&')+'%';

export async function listRunLog(db: HubStore,filters: Filters) {
  let query = db.from('runa_ai_hub_runs')
    .select('id,provider_id,provider,model,ms,cost_usd,success,created_at,operation,agent_id,data_level,provider_kind,external_approved,group_id,attempt',{count:'exact'})
    .eq('workspace',workspace);
  if (filters.provider) query=query.ilike('provider',contains(filters.provider));
  if (filters.model) query=query.ilike('model',contains(filters.model));
  if (filters.operation) query=query.eq('operation',filters.operation);
  if (filters.agent) query=query.eq('agent_id',filters.agent);
  if (filters.outcome) query=query.eq('success',filters.outcome==='success');
  if (filters.group) query=query.eq('group_id',filters.group).order('attempt');
  const offset = (filters.page-1)*pageSize;
  const {data,count,error} = await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+pageSize-1);
  if (error?.code==='PGRST103') return {entries:[],more:false};
  if (error) throw error;
  return {entries:(data??[]) as LogEntry[],more:(count??0)>offset+pageSize};
}
