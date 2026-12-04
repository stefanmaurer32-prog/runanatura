import 'server-only';

import type { requireAudioAdmin } from '../../../../lib/runa-audio';
import type { ScriptDraft } from './script-text';

type AudioAdmin = Awaited<ReturnType<typeof requireAudioAdmin>>;

export type SavedScript = ScriptDraft & {
  id: string;
  revision: number;
  updated_at: string;
};

const fields = 'id,title,theme,planned_minutes,body,revision,updated_at';

export async function listScripts({ supabase }: AudioAdmin) {
  const { data, error } = await supabase.from('runa_meditation_scripts')
    .select('id,title,theme,planned_minutes,updated_at').order('updated_at', { ascending: false }).order('id');
  if (error) throw error;
  return data as Omit<SavedScript, 'body' | 'revision'>[];
}

export async function loadScript({ supabase }: AudioAdmin, id: string) {
  const { data, error } = await supabase.from('runa_meditation_scripts').select(fields).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as SavedScript | null;
}

export async function saveScriptDraft(admin: AudioAdmin, id: string, revision: number | null, draft: ScriptDraft) {
  const table = admin.supabase.from('runa_meditation_scripts');
  if (revision === null) {
    const result = await table.insert({ id, ...draft });
    if (!result.error) return true;
    if (result.error.code !== '23505') throw result.error;
    const existing = await loadScript(admin, id);
    return existing?.title === draft.title && existing.theme === draft.theme
      && existing.planned_minutes === draft.planned_minutes && existing.body === draft.body;
  }

  const result = await table.update({ ...draft, revision: revision + 1, updated_at: new Date().toISOString() })
    .eq('id', id).eq('revision', revision).select('id').maybeSingle();
  if (result.error) throw result.error;
  return result.data !== null;
}
