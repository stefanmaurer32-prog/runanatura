'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { businessAnalystAgentId,businessFindings } from '../../../../lib/ai-hub/business-analyst';
import { readBusinessOverview } from '../../../../lib/ai-hub/business-overview';
import { agentProfiles,input,providerId } from '../../../../lib/ai-hub/config';
import { persistTask,priorities,taskActions,tasksPath,transitionTask,type TaskAction,type TaskPriority } from '../../../../lib/ai-hub/tasks';

const validRevision = (value: number) => Number.isSafeInteger(value) && value>0 && value<2147483647;
function dateValid(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}

function finish(code: string,id: string=''): never {
  revalidatePath(tasksPath);
  redirect(tasksPath+'?meldung='+code+(id ? '&aufgabe='+encodeURIComponent(id)+'#aufgabe' : ''));
}

function statusFor(error: unknown) {
  const code = (error as {code?:string}|null)?.code;
  return code==='23505' ? 'bereits-offen' : code==='22023'||code==='23514' ? 'ungueltig' : 'fehler';
}

export async function saveTask(id: string,revision: number,form: FormData) {
  const admin = await requireAdminSectionUser();
  if (id && (!providerId(id)||!validRevision(revision))) finish('ungueltig');
  const title = input(form,'title'),details = input(form,'details'),due = input(form,'due');
  const priority = input(form,'priority') as TaskPriority,owner = input(form,'owner'),agent = input(form,'agent');
  if (!title || title.length>140 || details.length>5000 || !Object.hasOwn(priorities,priority) || (due&&!dateValid(due)) ||
    (owner&&!providerId(owner)) || (agent&&!agentProfiles.some(([key])=>key===agent))) finish('ungueltig',id||'neu');

  let saved: string|null;
  try {
    saved = await persistTask(admin,id||null,id?revision:null,{
      title,details,priority,due_on:due||null,assignee_id:owner||null,agent_id:agent||null
    });
  } catch (error) { finish(statusFor(error),id||'neu'); }
  finish(saved?'gespeichert':'konflikt',saved??id);
}

export async function moveTask(id: string,revision: number,form: FormData) {
  const admin = await requireAdminSectionUser();
  const action = input(form,'operation') as TaskAction,note = input(form,'note');
  if (!providerId(id)||!validRevision(revision)||!Object.hasOwn(taskActions,action)||note.length>600) finish('ungueltig',providerId(id)?id:'');

  let moved: boolean;
  try { moved = await transitionTask(admin,id,revision,action,note); }
  catch (error) { finish(statusFor(error),id); }
  finish(moved?'status':'konflikt',id);
}

export async function adoptFinding(findingId: string) {
  const admin = await requireAdminSectionUser();
  const overview = await readBusinessOverview(admin,3).catch(()=>null);
  const finding = overview && businessFindings(overview).find(item=>item.id===findingId);
  if (!finding) finish('hinweis-fehlt');
  let saved: string|null;
  try {
    saved = await persistTask(admin,null,null,{
      title:finding.title,details:finding.evidence,priority:'normal',due_on:null,assignee_id:null,agent_id:businessAnalystAgentId
    },'business:'+finding.id);
  } catch (error) { finish(statusFor(error)); }
  finish(saved?'uebernommen':'konflikt',saved??'');
}

export async function adoptModelReport(form: FormData) {
  const admin = await requireAdminSectionUser();
  const text = input(form,'report');
  if (!text || text.length>12000) finish('ungueltig');
  const details = text.length>5000 ? text.slice(0,4950).trimEnd()+'\n\n[Auszug aus dem Modellbericht]' : text;
  let saved: string|null;
  try {
    saved = await persistTask(admin,null,null,{
      title:'Modellbericht des Business-Analysten prüfen',details,priority:'normal',
      due_on:null,assignee_id:null,agent_id:businessAnalystAgentId
    });
  } catch (error) { finish(statusFor(error)); }
  finish(saved?'gespeichert':'konflikt',saved??'');
}
