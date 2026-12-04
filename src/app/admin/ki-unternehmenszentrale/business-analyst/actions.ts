'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { analystCanIncludeActivity, analystModel, businessAnalystAgentId, businessAnalysisPrompt } from '../../../../lib/ai-hub/business-analyst';
import { readBusinessActivity, readBusinessOverview } from '../../../../lib/ai-hub/business-overview';
import { hubPath, rankModels } from '../../../../lib/ai-hub/config';
import { ModelCallBlocked } from '../../../../lib/ai-hub/model-usage';
import { requestModel } from '../../../../lib/ai-hub/provider-server';
import { hubStore, readHub, recordRun } from '../../../../lib/ai-hub/store';

export type AnalysisState = { error?: string; report?: { text: string; model: string; date: string } };

export async function runBusinessAnalysis(revision: number,_previous: AnalysisState,form: FormData): Promise<AnalysisState> {
  const [admin,db] = await Promise.all([requireAdminSectionUser(),hubStore()]);
  try {
    const [overview,current] = await Promise.all([readBusinessOverview(admin,3),readHub(db)]);
    if (current.revision!==revision) return {error:'Die Agentenkonfiguration wurde geändert. Lade die Seite neu, bevor du die Analyse startest.'};
    const candidate = analystModel(current.config);
    if (!candidate) return {error:'Aktiviere den Business-Analysten und weise ihm ein Modell zu, das interne Kennzahlen verarbeiten darf.'};
    const { provider, model, key } = candidate;
    if (provider.kind!=='local' && form.get('consent')!=='on') {
      return {error:'Bestätige zuerst, dass die aggregierten Kennzahlen an diesen Anbieter gesendet werden dürfen.'};
    }
    const includeActivity = form.get('activity')==='on';
    if (includeActivity && !analystCanIncludeActivity(candidate)) {
      return {error:'Die Kennzahlen für Lernwelt, Audiothek und Community brauchen ein für vertrauliche Daten freigegebenes lokales Modell.'};
    }
    const activity = includeActivity ? await readBusinessActivity(admin,3).catch(()=>null) : undefined;
    if (activity===null) return {error:'Die gewählten Kennzahlen konnten gerade nicht geladen werden. Versuche es erneut.'};
    const classification = includeActivity ? 'confidential' : 'internal';
    const externalApproval = provider.kind==='local' ? undefined : {providerId:provider.id,revision,classification} as const;
    const prompt = businessAnalysisPrompt(overview,activity);
    if (!rankModels([candidate],[],'manual',classification,key,prompt).length) {
      return {error:'Das gewählte Modell kann den Kennzahlenbericht mit seiner verfügbaren Kontextlänge nicht verarbeiten.'};
    }
    const started = performance.now();
    const entry = {provider_id:provider.id,provider:provider.name,model:model.id};
    let result;
    try {
      result = await requestModel({db,revision,agentId:businessAnalystAgentId},provider,model,prompt,classification,{externalApproval});
    } catch (error) {
      if (error instanceof ModelCallBlocked) {
        revalidatePath(hubPath);
        return {error:error.message};
      }
      await recordRun(db,{...entry,ms:Math.round(performance.now()-started),cost_usd:null,success:false});
      revalidatePath(hubPath);
      return {error:'Das zugewiesene Modell konnte keine Analyse liefern. Prüfe den Anbieter und versuche es erneut.'};
    }
    await recordRun(db,{...entry,ms:Math.round(performance.now()-started),cost_usd:result.cost,success:true});
    revalidatePath(hubPath);
    return {report:{text:result.text,model:provider.name+' · '+model.name,date:overview.snapshot_at}};
  } catch {
    return {error:'Die Analyse konnte gerade nicht gestartet werden. Lade die Seite neu und versuche es erneut.'};
  }
}
