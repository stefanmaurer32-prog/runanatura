'use server';

import { redirect } from 'next/navigation';
import { isAudioUuid, requireAudioAdmin } from '../../../../lib/runa-audio';
import { saveScriptDraft } from './script-database';
import { isScriptTheme, SCRIPT_BODY_LIMIT, SCRIPT_TITLE_LIMIT, scriptMinutes } from './script-text';

export type ScriptSaveState = { error: string | null };

export async function saveMeditationScript(
  id: string,
  revision: number | null,
  _state: ScriptSaveState,
  form: FormData
): Promise<ScriptSaveState> {
  const admin = await requireAudioAdmin();
  if (!isAudioUuid(id) || (revision !== null && (!Number.isInteger(revision) || revision < 1 || revision >= 2147483647))) {
    return { error: 'Der Entwurf konnte nicht zugeordnet werden.' };
  }

  const title = form.get('title');
  const rawBody = form.get('body');
  const body = typeof rawBody === 'string' ? rawBody.replace(/\r\n?/g, '\n').trim() : '';
  const theme = form.get('theme');
  const minutes = form.get('minutes');
  const plannedMinutes = typeof minutes === 'string' ? Number(minutes) : NaN;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > SCRIPT_TITLE_LIMIT
      || !body || body.length > SCRIPT_BODY_LIMIT
      || !isScriptTheme(theme) || !scriptMinutes.some(value => value === plannedMinutes)) {
    return { error: 'Prüfe den Titel, den Text und die Zieldauer.' };
  }

  try {
    const saved = await saveScriptDraft(admin, id, revision, {
      title: title.trim(), body, theme, planned_minutes: plannedMinutes
    });
    if (!saved) return { error: 'Der Entwurf wurde inzwischen bearbeitet. Sichere deine Texteingaben und lade die aktuelle Fassung.' };
  } catch (error) {
    console.error('[RUNA NATURA] Meditationstext konnte nicht gespeichert werden', error);
    return { error: 'Der Entwurf konnte gerade nicht gespeichert werden.' };
  }

  redirect(`/admin/audio/skripte/${id}?gespeichert=1`);
}
