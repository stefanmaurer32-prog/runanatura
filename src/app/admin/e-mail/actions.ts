'use server';

import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { isLessonId } from '../../../lib/course-curriculum';
import { loadEmailPlaceholders } from '../../../lib/email-placeholder-data';
import { blankDraft, emailReleaseIssues, readEmailDraft, segments, type EmailTemplate } from '../../../lib/email-template';

const base = '/admin/e-mail';

export async function saveEmailDraft(id: string | null, revision: number | null, _error: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const draft = readEmailDraft(form);
  if (typeof draft === 'string') return draft;
  const table = supabase.from('runa_email_templates');

  if (id === null) {
    const segment = form.get('segment');
    const purpose = form.get('purpose');
    if (typeof segment !== 'string' || !Object.hasOwn(segments, segment) || !['transactional', 'marketing'].includes(String(purpose))) {
      return 'Wähle einen Bereich und eine Art für die Vorlage.';
    }
    const { data, error } = await table.insert({ segment, purpose, draft }).select('id').single();
    if (error || !data) return 'Die Vorlage konnte gerade nicht erstellt werden.';
    redirect(`${base}/${data.id}?meldung=gespeichert`);
  }

  if (!isLessonId(id) || !Number.isSafeInteger(revision)) return 'Die Vorlage wurde nicht gefunden.';
  const { data, error } = await table.update({ draft })
    .eq('id', id).eq('revision', revision).is('trashed_at', null).select('id').maybeSingle();
  if (error) return 'Der Entwurf konnte gerade nicht gespeichert werden.';
  if (!data) return 'Die Vorlage wurde inzwischen geändert. Sichere deinen Text vor dem Neuladen.';
  redirect(`${base}/${id}?meldung=gespeichert`);
}

export async function changeEmailTemplate(
  id: string, revision: number, operation: 'release' | 'trash' | 'recover' | 'duplicate' | 'restore',
  historyRevision: number | null, _error: string, _form: FormData
) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id) || !Number.isSafeInteger(revision) || revision < 1) return 'Die Vorlage wurde nicht gefunden.';
  const table = supabase.from('runa_email_templates');
  const { data, error } = await table.select('id,segment,event_key,purpose,draft,released,revision,trashed_at').eq('id', id).maybeSingle();
  if (error || !data) return 'Die Vorlage konnte nicht geladen werden.';
  const template = data as EmailTemplate;
  if (template.revision !== revision) return 'Die Vorlage wurde inzwischen geändert. Lade die aktuelle Fassung.';
  if (Boolean(template.trashed_at) !== (operation === 'recover')) return 'Diese Aktion ist im aktuellen Status nicht verfügbar.';

  let changes: { draft?: unknown; released?: unknown; trashed_at?: string | null };
  let status: string;
  switch (operation) {
    case 'duplicate': {
      const { data: copy, error: failure } = await table.insert({
        segment: template.segment, event_key: template.event_key, purpose: template.purpose,
        draft: { ...template.draft, title: `${template.draft.title.slice(0, 111)} (Kopie)` }
      }).select('id').single();
      if (failure || !copy) return 'Die Kopie konnte gerade nicht erstellt werden.';
      redirect(`${base}/${copy.id}?meldung=kopiert`);
    }
    case 'release': {
      const placeholders = await loadEmailPlaceholders(supabase).catch(() => null);
      if (!placeholders) return 'Die Platzhalter konnten nicht geprüft werden. Versuche es erneut.';
      const issues = emailReleaseIssues({ ...blankDraft, ...template.draft }, placeholders, template.segment);
      if (issues.length) return issues.join(' ');
      changes = { released: template.draft };
      status = 'freigegeben';
      break;
    }
    case 'trash':
      changes = { trashed_at: new Date().toISOString(), released: null };
      status = 'papierkorb';
      break;
    case 'recover':
      changes = { trashed_at: null };
      status = 'wiederhergestellt';
      break;
    case 'restore': {
      const { data: version, error: failure } = await supabase.from('runa_email_template_versions')
        .select('draft').eq('template_id', id).eq('revision', historyRevision).maybeSingle();
      if (failure || !version) return 'Diese Fassung konnte nicht gefunden werden.';
      changes = { draft: version.draft };
      status = 'version';
      break;
    }
    default: return 'Unbekannte Aktion.';
  }

  const { data: changed, error: failure } = await table.update(changes).eq('id', id).eq('revision', revision).select('id').maybeSingle();
  if (failure) return 'Die Änderung konnte gerade nicht gespeichert werden.';
  if (!changed) return 'Die Vorlage wurde inzwischen geändert. Lade die aktuelle Fassung.';
  if (operation === 'trash') redirect(`${base}?ansicht=papierkorb`);
  redirect(`${base}/${id}?meldung=${status}`);
}
