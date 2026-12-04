import 'server-only';

import { workspace } from './config';
import type { HubStore } from './store';

const blockedCalls = {
  provider_limit:'Das monatliche Aufruflimit dieses Anbieters ist erreicht.',
  agent_limit:'Das monatliche Aufruflimit dieses Agenten ist erreicht.',
  changed:'Die KI-Einstellungen wurden geändert. Lade die Seite neu und prüfe die aktuelle Fassung.',
  unavailable:'Das Aufrufkontingent konnte gerade nicht geprüft werden.'
} as const;

export class ModelCallBlocked extends Error {
  constructor(readonly reason: keyof typeof blockedCalls) {
    super(blockedCalls[reason]);
  }
}

export type ModelCallScope = { db: HubStore; revision: number; agentId?: string };

export async function reserveModelCall({db,revision,agentId}: ModelCallScope,provider: string) {
  const {data,error} = await db.rpc('runa_ai_reserve_model_call',{
    p_workspace:workspace,p_revision:revision,p_provider:provider,p_agent:agentId??null
  });
  if (!error && data==='reserved') return;
  const reason = !error && (data==='provider_limit'||data==='agent_limit'||data==='changed') ? data : 'unavailable';
  throw new ModelCallBlocked(reason);
}

export async function readMonthlyUsage(db: HubStore) {
  const {data,error} = await db.rpc('runa_ai_monthly_usage',{p_workspace:workspace});
  if (error || !Array.isArray(data)) throw new Error('Der Aufrufstand konnte nicht geladen werden.');
  const result = {provider:new Map<string,number>(),agent:new Map<string,number>()};
  for (const item of data) {
    if ((item?.scope==='provider'||item?.scope==='agent') && typeof item.key==='string'
      && typeof item.used==='number' && Number.isSafeInteger(item.used) && item.used>=0) {
      result[item.scope as keyof typeof result].set(item.key,item.used);
    }
  }
  return result;
}
