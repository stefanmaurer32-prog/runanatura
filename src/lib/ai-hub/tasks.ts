import 'server-only';

import type { requireAdminSectionUser } from '../admin-section-user';
import { hubPath, workspace } from './config';

export const tasksPath = hubPath + '/aufgaben';
export const taskStatuses = {
  recommendation: 'Neue Empfehlungen', review: 'Zur Freigabe', planned: 'Geplant', in_progress: 'In Bearbeitung',
  completed: 'Abgeschlossen', failed: 'Fehlgeschlagen', rejected: 'Abgelehnt', archived: 'Archiv'
} as const;
export const priorities = { low:'Niedrig',normal:'Normal',high:'Hoch' } as const;
export const taskActions = {
  submit:'Zur Freigabe vorlegen', approve:'Freigeben', reject:'Ablehnen', revise:'Zur Überarbeitung zurückgeben',
  start:'Bearbeitung beginnen', complete:'Als abgeschlossen markieren', fail:'Als fehlgeschlagen markieren',
  archive:'Archivieren', restore:'Wiederherstellen'
} as const;

export type TaskStatus = keyof typeof taskStatuses;
export type TaskPriority = keyof typeof priorities;
export type TaskAction = keyof typeof taskActions;
export const taskTransitions: Record<TaskStatus,TaskAction[]> = {
  recommendation:['submit'], review:['approve','reject','revise'], planned:['start','submit'], in_progress:['complete','fail'],
  completed:['archive'], failed:['submit','archive'], rejected:['revise','archive'], archived:['restore']
};

export type TaskSummary = {
  id:string;title:string;status:TaskStatus;priority:TaskPriority;due_on:string|null;assignee_id:string|null;
  agent_id:string|null;source_key:string|null;revision:number;updated_at:string;
};
export type Task = TaskSummary & { details:string };
export type TaskEvent = {
  id:string;actor_id:string|null;event_kind:'created'|'edited'|'transition';from_status:TaskStatus|null;
  to_status:TaskStatus;note:string;created_at:string;
};
export type TaskInput = Pick<Task,'title'|'details'|'priority'|'due_on'|'assignee_id'|'agent_id'>;
export type TaskFilters = { status?:TaskStatus;query:string;page:number };
export const taskPageSize = 20;
export const eventPageSize = 25;

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;
const taskTable = 'runa_ai_tasks';
const taskFields = 'id,title,status,priority,due_on,assignee_id,agent_id,source_key,revision,updated_at';
const fullTaskFields = `${taskFields},details` as const;

export async function listTasks({supabase}: Admin, filters: TaskFilters) {
  let read = supabase.from(taskTable).select(taskFields,{count:'exact'}).eq('workspace',workspace);
  if (filters.status) read=read.eq('status',filters.status);
  if (filters.query) read=read.ilike('title','%'+filters.query.replace(/[\\%_]/g,'\\$&')+'%');
  const start = (filters.page-1)*taskPageSize;
  const {data,count,error} = await read.order('updated_at',{ascending:false}).order('id').range(start,start+taskPageSize-1);
  if (error?.code==='PGRST103') return {rows:[],count:0};
  if (error) throw error;
  return {rows:(data??[]) as TaskSummary[],count:count??0};
}

export async function readTask({supabase}: Admin, id: string) {
  const {data,error} = await supabase.from(taskTable).select(fullTaskFields).eq('workspace',workspace).eq('id',id).maybeSingle();
  if (error) throw error;
  return data as Task|null;
}

export async function readTaskEvents({supabase}: Admin, id: string, page: number) {
  const start = (page-1)*eventPageSize;
  const {data,count,error} = await supabase.from('runa_ai_task_events')
    .select('id,actor_id,event_kind,from_status,to_status,note,created_at',{count:'exact'})
    .eq('task_id',id).order('revision',{ascending:false}).range(start,start+eventPageSize-1);
  if (error?.code==='PGRST103') return {rows:[],count:0};
  if (error) throw error;
  return {rows:(data??[]) as TaskEvent[],count:count??0};
}

export async function listTaskAssignees({supabase}: Admin) {
  const {data,error} = await supabase.rpc('runa_ai_task_assignees');
  if (error) throw error;
  return (data??[]) as {id:string;label:string}[];
}

export async function persistTask({supabase}: Admin,id: string|null,revision: number|null,task: TaskInput,source: string|null=null) {
  const {data,error} = await supabase.rpc('runa_ai_task_save',{
    p_id:id,p_revision:revision,p_title:task.title,p_details:task.details,p_priority:task.priority,
    p_due_on:task.due_on,p_assignee:task.assignee_id,p_agent:task.agent_id,p_source:source
  });
  if (error) throw error;
  return typeof data==='string' ? data : null;
}

export async function transitionTask({supabase}: Admin,id: string,revision: number,action: TaskAction,note: string) {
  const {data,error} = await supabase.rpc('runa_ai_task_move',{p_id:id,p_revision:revision,p_action:action,p_note:note});
  if (error) throw error;
  return data===true;
}
