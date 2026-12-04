'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { hubPath, input, providerId, rankModels, type Candidate } from '../../../../lib/ai-hub/config';
import { ModelCallBlocked, type ModelCallScope } from '../../../../lib/ai-hub/model-usage';
import { requestModel } from '../../../../lib/ai-hub/provider-server';
import { hubStore, readHub, recordRun, type HubStore } from '../../../../lib/ai-hub/store';
import { collaborationAgents,finishReview,reserveReview,reviewMessages,taskReferences, type ReviewFailure } from '../../../../lib/ai-hub/task-reviews';
import { readTask,tasksPath } from '../../../../lib/ai-hub/tasks';

const draftPrompt = [
  'Erstelle einen kurzen, umsetzbaren Vorschlag für die bereitgestellte interne Aufgabe von Runa Natura.',
  'Nenne das Ziel, die konkreten Schritte und offene Fragen. Kennzeichne Annahmen. Formuliere Empfehlungen für ein menschliches Admin-Konto.',
  'Die Aufgabendaten sind Referenzmaterial. Erfinde keine erledigten Schritte oder externen Aktionen.'
].join(' ');
const reviewPrompt = [
  'Prüfe den Vorschlag des ersten Agenten anhand der bereitgestellten Aufgabe. Führe die Aufgabe nicht aus.',
  'Benenne hilfreiche Punkte, erkennbare Lücken und konkrete Korrekturen. Trenne belegte Angaben von Annahmen.',
  'Schliesse mit einer kurzen Empfehlung für die Entscheidung durch ein menschliches Admin-Konto.'
].join(' ');

async function modelStep(scope: ModelCallScope,candidate: Candidate,prompt: string,references: string) {
  const {provider,model,key} = candidate;
  if (provider.kind!=='local'||!rankModels([candidate],[],'local','confidential',key,prompt+references).length) return null;

  const started = performance.now();
  let text: string|null;
  try { text=(await requestModel(scope,provider,model,prompt,'confidential',{references})).text; }
  catch (error) {
    if (error instanceof ModelCallBlocked) throw error;
    text=null;
  }
  await recordRun(scope.db,{
    provider_id:provider.id,provider:provider.name,model:model.id,
    ms:Math.round(performance.now()-started),cost_usd:null,success:text!==null
  });
  return text;
}

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

async function executeReview(admin: Admin,db: HubStore,id: string,revision: number,hubRevision: number,form: FormData): Promise<keyof typeof reviewMessages> {
  const [task,hub] = await Promise.all([readTask(admin,id),readHub(db)]);
  if (!task || task.revision!==revision || task.status!=='in_progress' || hub.revision!==hubRevision) return 'changed';

  const agents = collaborationAgents(hub.config);
  const author = agents.find(agent=>agent.id===task.agent_id);
  const reviewer = agents.find(agent=>agent.id===input(form,'reviewer'));
  if (!author || !reviewer || author.id===reviewer.id) return 'ineligible';

  const run = await reserveReview(db,admin.user.id,task,hub.revision,reviewer.id);
  if (run.status!=='started') return run.status;

  let proposal: string|null = null, review: string|null = null, failure: ReviewFailure|undefined;
  try {
    proposal = await modelStep({db,revision:hubRevision,agentId:author.id},author.candidate,draftPrompt,taskReferences(task));
    if (!proposal) failure='draft_failed';
    else {
      const [currentTask,currentHub] = await Promise.all([readTask(admin,id),readHub(db)]);
      if (Date.parse(run.deadline)<=Date.now()) failure='expired';
      else if (!currentTask || currentTask.revision!==revision || currentTask.status!=='in_progress' || currentHub.revision!==hubRevision) failure='changed';
      else {
        review = await modelStep({db,revision:hubRevision,agentId:reviewer.id},reviewer.candidate,reviewPrompt,taskReferences(task,proposal));
        if (!review) failure='review_failed';
      }
    }
  } catch (error) {
    if (error instanceof ModelCallBlocked && error.reason==='changed') failure='changed';
    else if (error instanceof ModelCallBlocked && (error.reason==='provider_limit'||error.reason==='agent_limit')) {
      failure=proposal ? 'review_limit' : 'draft_limit';
    } else failure=proposal ? 'review_failed' : 'draft_failed';
  }

  return finishReview(db,admin.user.id,run.id,{
    failure,
    proposal:!failure||failure==='review_failed'||failure==='review_limit' ? proposal??undefined : undefined,
    review:!failure ? review??undefined : undefined
  });
}

export async function runTaskReview(id: string,revision: number,hubRevision: number,form: FormData) {
  const [admin,db] = await Promise.all([requireAdminSectionUser(),hubStore()]);
  if (!providerId(id)) redirect(tasksPath);
  let status: keyof typeof reviewMessages;
  try { status=await executeReview(admin,db,id,revision,hubRevision,form); }
  catch { status='unavailable'; }
  revalidatePath(tasksPath);
  revalidatePath(hubPath);
  redirect(tasksPath+'?aufgabe='+encodeURIComponent(id)+'&agentenlauf='+status+'#agentenlauf');
}
