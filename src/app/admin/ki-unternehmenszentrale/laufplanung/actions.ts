'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { agentProfiles,input } from '../../../../lib/ai-hub/config';
import { schedulesPath,setAgentSchedule,takeAgentSchedule,type ScheduleStatus } from '../../../../lib/ai-hub/schedules';
import { tasksPath } from '../../../../lib/ai-hub/tasks';

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}

function finish(agentId: string,status: ScheduleStatus): never {
  revalidatePath(schedulesPath);
  const query = new URLSearchParams({meldung:status});
  const anchor = agentProfiles.some(([id])=>id===agentId) ? '#plan-'+agentId : '';
  redirect(schedulesPath+'?'+query+anchor);
}

export async function saveSchedule(agentId: string,revision: number,hubRevision: number,form: FormData) {
  const admin = await requireAdminSectionUser();
  const start = input(form,'start');
  const operation = input(form,'operation');
  if (operation!=='pause' && (operation!=='save'||!validDate(start))) finish(agentId,'invalid');
  const result = await setAgentSchedule(admin,agentId,revision,hubRevision,operation==='pause' ? null : start).catch(()=>'unavailable' as const);
  finish(agentId,result);
}

export async function takeSchedule(agentId: string,revision: number,hubRevision: number) {
  const admin = await requireAdminSectionUser();
  const result = await takeAgentSchedule(admin,agentId,revision,hubRevision).catch(()=>null);
  if (!result?.taskId) finish(agentId,result?.status??'unavailable');
  revalidatePath(schedulesPath);
  revalidatePath(tasksPath);
  redirect(tasksPath+'?meldung=zeitplan&aufgabe='+result.taskId+'#aufgabe');
}
