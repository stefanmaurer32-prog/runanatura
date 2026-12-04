import 'server-only';

import { requireAdminSectionUser } from '../admin-section-user';
import { createAdminClient } from '../supabase/admin';
import { workspace, type HubConfig, type Run } from './config';
import type { RunRecord } from './run-log';

export type HubStore = ReturnType<typeof createAdminClient>;

// This module authorises the account before obtaining the service connection.
// Every call below is scoped to the workspace belonging to this Runa deployment.
export async function hubStore() {
  await requireAdminSectionUser();
  return createAdminClient();
}

export async function readHub(db: HubStore) {
  const { data, error } = await db.from('runa_ai_hub').select('config,revision').eq('workspace', workspace).single();
  if (error || !data) throw new Error('Die KI-Unternehmenszentrale konnte nicht geladen werden.');
  return { config: data.config as HubConfig, revision: data.revision as number };
}

export async function saveHub(db: HubStore, config: HubConfig, revision: number, label: string) {
  const changed = { ...config, changes: [{ label, at: new Date().toISOString() }, ...config.changes].slice(0,50) };
  const { data, error } = await db.from('runa_ai_hub').update({ config: changed, revision: revision + 1 })
    .eq('workspace', workspace).eq('revision', revision).select('revision').maybeSingle();
  if (error) throw new Error('Die Änderung konnte nicht gespeichert werden.');
  return Boolean(data);
}

export async function recentRuns(db: HubStore): Promise<Run[]> {
  const { data, error } = await db.from('runa_ai_hub_runs')
    .select('provider_id,provider,model,ms,cost_usd,success,created_at')
    .eq('workspace', workspace).order('created_at', { ascending: false }).limit(60);
  if (error) throw new Error('Die Modellaufrufe konnten nicht geladen werden.');
  return data as Run[];
}

export async function recordRun(db: HubStore,run: RunRecord) {
  try {
    const {error} = await db.from('runa_ai_hub_runs').insert({...run,workspace});
    if (!error) return;
  } catch {
    // A logging outage must not discard an answer already received from the model.
  }
  console.error('[RUNA NATURA] Ein Modellaufruf konnte nicht protokolliert werden.');
}
