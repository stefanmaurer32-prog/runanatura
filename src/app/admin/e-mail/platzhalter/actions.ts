'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { emailPlaceholderSources, isEmailLink, protectedLinkSources, type PlaceholderSource } from '../../../../lib/email-placeholders';
import { segments } from '../../../../lib/email-template';

const path = '/admin/e-mail/platzhalter';

function read(form: FormData, field: string, limit: number) {
  const value = form.get(field);
  return typeof value === 'string' && value.length <= limit && !value.includes('\u0000') ? value.trim() : null;
}

export async function savePlaceholder(id: string | null, revision: number | null, _error: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (id !== null && (!isLessonId(id) || !Number.isSafeInteger(revision))) return 'Der Platzhalter wurde nicht gefunden.';
  const key = read(form, 'key', 60)?.toLowerCase();
  const label = read(form, 'label', 100);
  const description = read(form, 'description', 500);
  const rawSource = read(form, 'source', 60);
  const sample = read(form, 'sample', 2048);
  const fixedValue = read(form, 'fixed_value', 2048);
  const fallback = read(form, 'fallback', 2048);
  const rawMissing = read(form, 'on_missing', 10);
  const selectedSegments = form.getAll('segments').map(String);

  if (!key || !/^[a-z][a-z0-9_]{0,59}$/.test(key) || !label || description === null || sample === null ||
      !rawSource || rawSource !== 'fixed' && !Object.hasOwn(emailPlaceholderSources, rawSource) ||
      selectedSegments.some(segment => !Object.hasOwn(segments, segment))) {
    return 'Prüfe Name, Kürzel, Quelle und Verfügbarkeit. Das Kürzel darf nur Buchstaben, Ziffern und Unterstriche enthalten.';
  }
  const source = rawSource as PlaceholderSource;
  const kind = source === 'fixed' ? read(form, 'kind', 10) : emailPlaceholderSources[source].kind;
  const onMissing = protectedLinkSources.has(source) ? 'block' : rawMissing;
  const active = form.get('active') === 'on';
  const values = [sample, source === 'fixed' ? fixedValue : '', onMissing === 'replace' ? fallback : ''];
  if (!['text', 'link'].includes(kind ?? '') || !['block', 'replace', 'omit'].includes(onMissing ?? '') ||
      onMissing === 'replace' && !fallback || values.some(value => value === null || /[{}]{2}/.test(value))) {
    return 'Prüfe Typ und Werte. Der Ersatztext muss ausgefüllt sein, wenn er verwendet werden soll. Platzhalter können hier nicht verschachtelt werden.';
  }
  if (kind === 'link' && values.some(value => value && !isEmailLink(value))) {
    return 'Gib einen gültigen HTTPS-Link oder eine interne Seitenadresse ein.';
  }

  const { data, error } = await supabase.rpc('runa_save_email_placeholder', {
    p_id: id, p_revision: revision, p_settings: {
      key, label, description, source, kind, sample, fixed_value: source === 'fixed' ? fixedValue : '',
      on_missing: onMissing, fallback: onMissing === 'replace' ? fallback : '',
      segments: Object.keys(segments).filter(segment => selectedSegments.includes(segment)), archived: !active
    }
  });
  if (error || !data) {
    switch (error?.message) {
      case 'placeholder_key_taken': return 'Dieses Kürzel ist bereits vergeben oder als früheres Kürzel reserviert.';
      case 'placeholder_revision': return 'Der Platzhalter wurde inzwischen geändert. Lade die aktuelle Fassung.';
      case 'placeholder_in_use': return 'Eine gespeicherte Vorlage verwendet diesen Platzhalter. Prüfe die Verwendungen, bevor du ihn ausblendest oder einschränkst.';
      case 'placeholder_builtin_source': return 'Die Datenquelle dieses Standardplatzhalters ist fest mit Runa Natura verknüpft.';
      default: return 'Der Platzhalter konnte nicht gespeichert werden.';
    }
  }
  revalidatePath('/admin/e-mail', 'layout');
  redirect(`${path}/${data}?meldung=gespeichert`);
}
