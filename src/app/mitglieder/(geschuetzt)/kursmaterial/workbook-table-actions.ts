'use server';

import { redirect } from 'next/navigation';
import { isLessonId } from '../../../../lib/course-curriculum';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { requireRunaMember } from '../../../../lib/runa-member';
import { isWorkbookArchiveSlug, readWorkbookTableSearch, workbookArchiveHref, workbookTableSearchQuery, type WorkbookTableSearch } from '../../../../lib/workbook-archive-paths';
import type { WorkbookTableEntries } from '../../../../lib/workbook-table-answers';

const archive = workbookArchiveHref('tables');

export async function saveWorkbookTableEntries({ slug, lessonId, blockId, version, revision, entries }: {
  slug: string; lessonId: string; blockId: string; version: number; revision: string | null;
  entries: WorkbookTableEntries;
}) {
  const { supabase } = await requireRunaMember();
  if (!isMaterialSlug(slug) || !isLessonId(lessonId) || !isLessonId(blockId) ||
      !Number.isSafeInteger(version) || version < 1 || version > 2147483647 ||
      (revision !== null && !isLessonId(revision)) || !entries || typeof entries !== 'object' || Array.isArray(entries)) {
    return { error: 'Die Tabelle konnte nicht zugeordnet werden.' };
  }
  const cells = Object.entries(entries);
  if (!cells.length || cells.length > 48 || cells.some(([key, value]) =>
    !/^([0-9]|1[01])-[0-3]$/.test(key) || typeof value !== 'string' || value.length > 300 || value.includes('\u0000') || !value.trim()
  )) return { error: 'Prüfe deine Tabelleneingaben.' };

  const { data, error } = await supabase.rpc('runa_save_workbook_table_answer', {
    p_slug: slug, p_lesson: lessonId, p_block: blockId, p_version: version, p_revision: revision, p_entries: entries
  });
  if (error) return { error: 'Die Tabelle konnte gerade nicht gespeichert werden.' };
  if (!isLessonId(data)) return { error: 'Die Tabelle oder deine gespeicherte Fassung hat sich geändert. Lade deine aktuellen Eingaben als Text herunter und öffne die Lektion erneut.' };
  return { revision: data };
}

export async function deleteWorkbookTableAnswer(id: string, revision: string, workbookSlug?: string, search?: WorkbookTableSearch) {
  const { supabase, user } = await requireRunaMember();
  if (!isLessonId(id) || !isLessonId(revision)) redirect(archive);
  const { data, error } = await supabase.from('runa_workbook_table_answers').delete()
    .eq('id', id).eq('user_id', user.id).eq('revision', revision).select('id').maybeSingle();
  const query = workbookTableSearchQuery(readWorkbookTableSearch(search?.term, search?.field));
  query.set('meldung', error ? 'fehler' : data ? 'geloescht' : 'konflikt');
  redirect(workbookArchiveHref('tables', isWorkbookArchiveSlug(workbookSlug) ? workbookSlug : undefined, query));
}
