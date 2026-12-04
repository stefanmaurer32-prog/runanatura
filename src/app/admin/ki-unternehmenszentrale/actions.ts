'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  agentModes, agentsFor, budget, catalogue, classifications, emptyModel, hubPath, input, intervals, modelId, monthlyCallLimit,
  permitted, providerId, providerKinds, rankModels, routingModes, selection,
  type AgentSettings, type Candidate, type Classification, type ModelReply, type Provider, type ProviderKind, type RoutingMode
} from '../../../lib/ai-hub/config';
import { discoverProvider, encryptProviderKey, endpointFor, requestModel } from '../../../lib/ai-hub/provider-server';
import { hubStore, readHub, recentRuns, recordRun, saveHub, type HubStore } from '../../../lib/ai-hub/store';
import { ModelCallBlocked } from '../../../lib/ai-hub/model-usage';
import { approvedKnowledge, prepareKnowledge } from '../../../lib/ai-hub/knowledge';

type ReplyState = { error?: string; replies: ModelReply[] };

class HubInputError extends Error {}

function notify(section: string, message: string, selection?: { name: string; id: string }): never {
  revalidatePath(hubPath);
  const params = new URLSearchParams({ meldung: message });
  if (selection) params.set(selection.name, selection.id);
  redirect(hubPath + '?' + params + '#' + section);
}

function checkedRevision(actual: number, expected: number) {
  if (actual !== expected) throw new HubInputError('Die Einstellungen wurden inzwischen geändert. Prüfe die aktuelle Fassung.');
}

export async function updateAgent(id: string, revision: number, form: FormData) {
  const db = await hubStore();
  let message = 'Die Agentenkonfiguration wurde gespeichert.';
  try {
    const current = await readHub(db);
    checkedRevision(current.revision, revision);
    const agent = agentsFor(current.config).find(item => item.id === id);
    const name = input(form,'name'), mission = input(form,'mission'), sources = input(form,'sources'), model = input(form,'model');
    const mode = input(form,'mode') as AgentSettings['mode'], cadence = input(form,'cadence') as AgentSettings['cadence'];
    const limit = budget(input(form,'budget'));
    const monthlyCalls = monthlyCallLimit(input(form,'monthlyCalls'));
    if (!agent || !name || name.length > 100 || !mission || mission.length > 2000 || sources.length > 1000 ||
      !Object.hasOwn(agentModes, mode) || !Object.hasOwn(intervals, cadence) || limit === null || monthlyCalls===undefined ||
      (model && model !== agent.settings.model && !catalogue(current.config).some(item => item.key === model && item.provider.enabled))) {
      throw new HubInputError('Prüfe den Namen, den Auftrag, das Modell, das Budget und das Aufruflimit.');
    }
    const settings: AgentSettings = { name, mission, sources, model, mode, cadence, budget: limit, monthlyCalls:form.has('monthlyCalls') ? monthlyCalls : agent.settings.monthlyCalls, enabled: form.get('enabled') === 'on' };
    current.config.agents[id] = settings;
    checkedRevision(await saveHub(db,current.config,revision,'Agent bearbeitet · '+name) ? revision : -1,revision);
  } catch (error) {
    message = error instanceof HubInputError ? error.message : 'Die Agentenkonfiguration konnte nicht gespeichert werden.';
  }
  notify('ki-team',message,{name:'agent',id});
}

export async function updateProvider(id: string, revision: number, form: FormData) {
  const db = await hubStore();
  let message = 'Der Anbieter wurde gespeichert.';
  let selected = id || 'neu';
  try {
    const current = await readHub(db);
    checkedRevision(current.revision, revision);
    const existing = current.config.providers.find(item => item.id === id);
    const kind = input(form,'kind') as ProviderKind, privacy = input(form,'privacy') as Classification;
    const name = input(form,'name'), apiKey = input(form,'secret'), limit = budget(input(form,'budget'));
    const monthlyCalls = monthlyCallLimit(input(form,'monthlyCalls'));
    const manual = [...new Set(input(form,'models').split(/[\r\n]+/).map(value=>value.trim()).filter(Boolean))];
    if ((id && !existing) || !name || name.length > 100 || !Object.hasOwn(providerKinds,kind) || !Object.hasOwn(classifications,privacy) ||
      apiKey.length > 4096 || /[\r\n]/.test(apiKey) || limit === null || monthlyCalls===undefined || manual.length > 100 || manual.some(id => !modelId(id))) {
      throw new HubInputError('Prüfe den Anbieter, den Schlüssel, die Modell-IDs und das Aufruflimit.');
    }
    let endpoint: string;
    try { endpoint = endpointFor(kind,input(form,'endpoint')); }
    catch (error) { throw new HubInputError((error as Error).message); }

    const key = existing?.id ?? randomUUID();
    const moved = existing && (existing.endpoint !== endpoint || existing.kind !== kind);
    const secret = apiKey ? encryptProviderKey(key,apiKey)
      : moved || form.get('clear') === 'on' ? null : existing?.secret ?? null;
    const retained = moved ? [] : existing?.models ?? [];
    const discovered = retained.filter(model => !model.manual);
    const models = [...discovered,...manual.filter(id => !discovered.some(model => model.id === id))
      .map(id => retained.find(model => model.id === id) ?? emptyModel(id))];
    const provider: Provider = {
      id: key, name, kind, endpoint, secret, models, budget: limit, monthlyCalls:form.has('monthlyCalls') ? monthlyCalls : existing?.monthlyCalls, privacy, enabled: form.get('enabled') === 'on',
      quota: !moved && secret === existing?.secret ? existing?.quota ?? null : null
    };
    current.config.providers = current.config.providers.filter(item => item.id !== key).concat(provider);
    checkedRevision(await saveHub(db,current.config,revision,'Anbieter gespeichert · '+name) ? revision : -1,revision);
    selected = key;
  } catch (error) {
    message = error instanceof HubInputError ? error.message : 'Der Anbieter konnte nicht gespeichert werden.';
  }
  notify('anbieter',message,{name:'anbieter',id:selected});
}

export async function providerOperation(id: string, revision: number, form: FormData) {
  const db = await hubStore();
  let message: string;
  try {
    const current = await readHub(db);
    checkedRevision(current.revision, revision);
    const provider = current.config.providers.find(item => item.id === id);
    if (!provider) throw new HubInputError('Der Anbieter ist nicht verfügbar.');
    const operation = form.get('operation');
    if (operation === 'discover') {
      try {
        const refreshed = await discoverProvider(provider);
        Object.assign(provider,refreshed);
        message = 'Verbindung erfolgreich. ' + refreshed.models.length + ' Modelle verfügbar.';
      } catch (error) {
        const reason = error instanceof Error ? error.message : '';
        throw new HubInputError(reason === 'fetch failed' ? 'Die Anbieter-API ist nicht erreichbar.' : reason || 'Die Anbieter-API ist nicht erreichbar.');
      }
    } else if (operation === 'remove') {
      current.config.providers = current.config.providers.filter(item => item.id !== id);
      for (const agent of Object.values(current.config.agents)) {
        if (selection(agent.model)?.provider === id) agent.model = '';
      }
      message = 'Der Anbieter und sein Schlüssel wurden entfernt.';
    } else throw new HubInputError('Die Aktion ist nicht verfügbar.');
    checkedRevision(await saveHub(db,current.config,revision,(operation === 'remove' ? 'Anbieter entfernt · ' : 'Modelle aktualisiert · ') + provider.name) ? revision : -1,revision);
  } catch (error) {
    message = error instanceof HubInputError ? error.message : 'Die Aktion konnte nicht abgeschlossen werden.';
  }
  notify('anbieter',message,form.get('operation')==='remove' ? undefined : {name:'anbieter',id});
}

export async function rateModel(form: FormData) {
  const db = await hubStore();
  let message = 'Die Bewertung wurde gespeichert.';
  try {
    const { config, revision } = await readHub(db);
    const chosen = selection(input(form,'model'));
    const quality = Number(input(form,'quality'));
    const provider = config.providers.find(item => item.id === chosen?.provider);
    const model = provider?.models.find(item => item.id === chosen?.model);
    if (!model || !Number.isInteger(quality) || quality < 1 || quality > 5) throw new HubInputError('Diese Bewertung ist ungültig.');
    model.quality = quality;
    checkedRevision(await saveHub(db,config,revision,'Modell bewertet · '+model.id) ? revision : -1,revision);
  } catch (error) {
    message = error instanceof HubInputError ? error.message : 'Die Bewertung konnte nicht gespeichert werden.';
  }
  notify('modellvergleich',message);
}

type ModelTask = {
  prompt:string;classification:Classification;knowledgeAgent:string;
  approvedProviders:Set<string>;renderedRevision:number;
};

function acceptsRun({provider}: Candidate,task: ModelTask) {
  return provider.kind==='local' || task.approvedProviders.has(provider.id);
}

async function taskContext(db: HubStore, config: Awaited<ReturnType<typeof readHub>>['config'], task: ModelTask) {
  if (!task.knowledgeAgent) return { classification:task.classification, references:undefined };
  const agent = agentsFor(config).find(item=>item.id===task.knowledgeAgent);
  if (!agent?.settings.enabled) throw new HubInputError('Dieser Agent ist nicht für einen Wissensaufruf aktiviert.');
  const entries = await approvedKnowledge(db,agent.id);
  if (!entries.length) throw new HubInputError('Dieser Agent hat keine freigegebenen Wissenseinträge.');
  const context = prepareKnowledge(entries,task.classification);
  return { classification:context.classification, references:JSON.stringify(context.references) };
}

async function ask(db: HubStore, candidate: Candidate, task: ModelTask): Promise<ModelReply> {
  const started = performance.now();
  // Recheck the current credentials and classification after every failed attempt.
  const { config,revision } = await readHub(db);
  const provider = config.providers.find(item => item.id === candidate.provider.id);
  const model = provider?.models.find(item => item.id === candidate.model.id);
  const item = { key: candidate.key, provider: candidate.provider.name, model: candidate.model.name };
  const context = await taskContext(db,config,task);
  const estimatedSize = new TextEncoder().encode(task.prompt+(context.references??'')).length+544;
  if (!provider || !model || !permitted(provider,model,context.classification) || provider.kind !== candidate.provider.kind ||
    (task.knowledgeAgent && provider.kind!=='local') || (context.references && model.context && estimatedSize>model.context) ||
    provider.endpoint !== candidate.provider.endpoint || provider.secret !== candidate.provider.secret ||
    (provider.kind!=='local' && (revision!==task.renderedRevision || !task.approvedProviders.has(provider.id)))) {
    return { ...item, error: 'Das Modell ist für diesen Auftrag nicht mehr freigegeben.' };
  }
  const externalApproval = provider.kind==='local' ? undefined : {providerId:provider.id,revision,classification:context.classification};
  let output;
  try {
    output = await requestModel({db,revision,agentId:task.knowledgeAgent||undefined},provider,model,task.prompt,context.classification,{
      references:context.references,externalApproval
    });
  }
  catch (error) {
    if (error instanceof ModelCallBlocked) return {...item,error:error.message};
    await recordRun(db,{
      provider_id: provider.id, provider: provider.name, model: model.id, ms: Math.round(performance.now()-started),
      cost_usd: null, success: false
    });
    return { ...item, error: 'Das Modell konnte für diesen Auftrag keine Antwort liefern.' };
  }
  const ms = Math.round(performance.now()-started);
  await recordRun(db,{ provider_id: provider.id, provider: provider.name, model: model.id, ms, cost_usd: output.cost, success: true });
  return { ...item, ...output, ms };
}

export async function compareModels(renderedRevision: number,_previous: ReplyState,form: FormData): Promise<ReplyState> {
  const db = await hubStore();
  const prompt = input(form,'prompt'), classification = input(form,'privacy') as Classification;
  const action = input(form,'action');
  if (!prompt || prompt.length > 4000 || !Object.hasOwn(classifications,classification)) return { replies: [], error: 'Erfasse eine Aufgabe und wähle die Datenstufe.' };
  const mode = (action === 'compare' ? 'balanced' : input(form,'mode')) as RoutingMode;
  if (!Object.hasOwn(routingModes,mode) || !['compare','route'].includes(action)) return { replies: [], error: 'Wähle einen gültigen Routingmodus.' };
  try {
    const knowledgeAgent = input(form,'knowledgeAgent');
    const approvedProviders = new Set(knowledgeAgent ? [] : form.getAll('externalProvider')
      .filter((value):value is string=>typeof value==='string' && providerId(value)));
    const task = {prompt,classification,knowledgeAgent,approvedProviders,renderedRevision};
    const [{config,revision},runs] = await Promise.all([readHub(db),recentRuns(db)]);
    if (approvedProviders.size && revision!==renderedRevision) {
      return {replies:[],error:'Die KI-Einstellungen wurden inzwischen geändert. Lade die Seite neu und erteile die Freigabe erneut.'};
    }
    const context = await taskContext(db,config,task);
    const candidates = catalogue(config).filter(candidate=>!task.knowledgeAgent || candidate.provider.kind==='local');
    const ranked = rankModels(candidates,runs,mode,context.classification,input(form,'model'),prompt+(context.references??''));
    if (action === 'compare') {
      const selected = [...new Set(form.getAll('comparison').filter((value):value is string=>typeof value==='string'))];
      const eligible = ranked.filter(candidate=>selected.includes(candidate.key));
      if (selected.length < 2 || selected.length > 4) return { replies: [], error: 'Wähle zwei bis vier Modelle aus.' };
      if (eligible.length !== selected.length) return { replies: [], error: 'Mindestens ein Modell ist für diese Datenstufe nicht freigegeben.' };
      if (!eligible.every(candidate=>acceptsRun(candidate,task))) {
        return {replies:[],error:'Gib alle ausgewählten externen Anbieter für diesen Parallelvergleich frei.'};
      }
      const replies = await Promise.all(eligible.map(candidate=>ask(db,candidate,task)));
      revalidatePath(hubPath);
      return { replies };
    }
    if (!ranked.length) return { replies: [], error: 'Für diese Aufgabe ist kein geeignetes Modell freigegeben.' };
    const available = ranked.filter(candidate=>acceptsRun(candidate,task));
    if (!available.length) return {replies:[],error:'Gib einen geeigneten externen Anbieter für diesen Lauf frei oder wähle ein lokales Modell.'};
    const attempts: ModelReply[] = [];
    for (const candidate of available.slice(0,3)) {
      const reply = await ask(db,candidate,task);
      attempts.push(reply);
      if (!reply.error) break;
    }
    revalidatePath(hubPath);
    return { replies: attempts };
  } catch (error) {
    return { replies: [], error: error instanceof HubInputError ? error.message : 'Der Modellaufruf konnte nicht abgeschlossen werden.' };
  }
}
