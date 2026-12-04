'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { agentProfiles, classifications, hubPath, input, providerId, type Classification } from '../../../../lib/ai-hub/config';
import {
  knowledgeCategories, knowledgePath, knowledgeStatuses, removeKnowledgeEntry, saveKnowledgeEntry,
  type KnowledgeCategory, type KnowledgeStatus
} from '../../../../lib/ai-hub/knowledge';
import { hubStore } from '../../../../lib/ai-hub/store';

function finish(code: string, id = ''): never {
  revalidatePath(knowledgePath);
  revalidatePath(hubPath);
  const selection = id ? '&eintrag='+encodeURIComponent(id) : '';
  redirect(knowledgePath+'?meldung='+code+selection+(id ? '#eintrag' : ''));
}

const revisionValid = (revision: number) => Number.isSafeInteger(revision) && revision>0 && revision<2147483647;

export async function saveKnowledge(id: string, revision: number, form: FormData) {
  const db = await hubStore();
  if (id && (!providerId(id) || !revisionValid(revision))) finish('ungueltig');
  const title = input(form,'title'), body = input(form,'body'), source = input(form,'source');
  const category = input(form,'category') as KnowledgeCategory, classification = input(form,'classification') as Classification;
  const status = input(form,'status') as KnowledgeStatus;
  const requestedAgents = form.getAll('agents');
  const agents = agentProfiles.map(([id])=>id).filter(id=>requestedAgents.includes(id));
  if (!title || title.length>140 || !body || body.length>12000 || source.length>240 ||
    !Object.hasOwn(knowledgeCategories,category) || !Object.hasOwn(classifications,classification) ||
    !Object.hasOwn(knowledgeStatuses,status) || requestedAgents.length!==agents.length) finish('ungueltig',id || 'neu');
  if (status==='active' && !agents.length) finish('zuordnung',id || 'neu');

  let saved: string | undefined;
  try { saved = await saveKnowledgeEntry(db,id,revision,{ title,body,source,category,classification,status,agents }); }
  catch { finish('fehler',id || 'neu'); }
  finish(saved ? 'gespeichert' : 'konflikt',saved ?? id);
}

export async function deleteKnowledge(id: string, revision: number, form: FormData) {
  const db = await hubStore();
  if (!providerId(id) || !revisionValid(revision)) finish('ungueltig');
  if (form.get('confirm')!=='on') finish('bestaetigen',id);
  let removed: boolean;
  try { removed = await removeKnowledgeEntry(db,id,revision); }
  catch { finish('fehler',id); }
  finish(removed ? 'entfernt' : 'konflikt',removed ? '' : id);
}
