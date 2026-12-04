import 'server-only';

import type { requireAdminSectionUser } from '../admin-section-user';
import { hubPath, providerId, workspace, type AgentSettings } from './config';

export const schedulesPath = hubPath+'/laufplanung';

export const scheduleMessages = {
  saved:'Der Termin wurde gespeichert.',
  paused:'Die Planung wurde pausiert.',
  taken:'Der Termin wurde als Empfehlung übernommen.',
  changed:'Die Planung oder die Agenteneinstellungen wurden inzwischen geändert.',
  agent:'Aktiviere den Agenten mit einem wiederkehrenden Intervall und speichere den Starttermin erneut.',
  not_due:'Der Termin ist noch nicht fällig.',
  invalid:'Wähle einen gültigen Starttermin ab heute.',
  already_taken:'Für diesen Termin besteht bereits eine Empfehlung. Wähle einen späteren Starttermin.',
  unavailable:'Die Planung konnte gerade nicht gespeichert werden.'
} as const;
export type ScheduleStatus = keyof typeof scheduleMessages;

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;
export type AgentSchedule = {
  agent_id:string;cadence:Exclude<AgentSettings['cadence'],'manual'>;next_on:string;
  active:boolean;last_due_on:string|null;last_task_id:string|null;revision:number;
};

function asStatus(value: unknown): ScheduleStatus {
  return typeof value==='string' && Object.hasOwn(scheduleMessages,value) ? value as ScheduleStatus : 'unavailable';
}

export async function listAgentSchedules({supabase}: Admin) {
  const {data,error} = await supabase.from('runa_ai_agent_schedules')
    .select('agent_id,cadence,next_on,active,last_due_on,last_task_id,revision').eq('workspace',workspace);
  if (error) throw error;
  return (data??[]) as AgentSchedule[];
}

export async function setAgentSchedule({supabase}: Admin,agentId: string,revision: number,hubRevision: number,start: string|null) {
  const {data,error} = await supabase.rpc('runa_ai_set_schedule',{
    p_agent:agentId,p_revision:revision,p_hub_revision:hubRevision,p_start:start
  });
  if (error) throw error;
  return asStatus(data);
}

export async function takeAgentSchedule({supabase}: Admin,agentId: string,revision: number,hubRevision: number) {
  const {data,error} = await supabase.rpc('runa_ai_take_schedule',{
    p_agent:agentId,p_revision:revision,p_hub_revision:hubRevision
  });
  if (error) throw error;
  if (data?.status==='taken' && typeof data.task_id==='string' && providerId(data.task_id)) return {status:'taken' as const,taskId:data.task_id};
  return {status:asStatus(data?.status),taskId:null};
}
