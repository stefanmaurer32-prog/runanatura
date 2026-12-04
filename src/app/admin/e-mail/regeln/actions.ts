'use server';

import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { allowsRuleDirection, offsetUnits, ruleEvents, type RuleEvent } from '../../../../lib/email-schedule';

const base = '/admin/e-mail/regeln';

export async function saveEmailRule(id: string | null, revision: number | null, _error: string, form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const title = form.get('title'), event = form.get('event'), templateId = form.get('templateId');
  const unit = form.get('unit'), rawAmount = form.get('amount'), rawOffer = form.get('offer');
  const direction = form.get('direction');
  const amount = direction === '0' ? 0 : Number(direction) * Number(rawAmount);
  if (typeof title !== 'string' || !title.trim() || title.length > 100 || typeof event !== 'string'
    || !Object.hasOwn(ruleEvents, event) || !isLessonId(templateId) || typeof unit !== 'string'
    || !Object.hasOwn(offsetUnits, unit) || !['-1','0','1'].includes(String(direction))
    || (direction !== '0' && (typeof rawAmount !== 'string' || !/^[1-9]\d{0,2}$/.test(rawAmount)))
    || Math.abs(amount) > 365) return 'Prüfe den Namen, die Vorlage und den zeitlichen Abstand.';

  const config = ruleEvents[event as RuleEvent];
  if (!allowsRuleDirection(event as RuleEvent, amount)) {
    return amount > 0 ? 'Wähle den Ereigniszeitpunkt oder einen Zeitpunkt davor.'
      : 'Wähle den Ereigniszeitpunkt oder einen Zeitpunkt danach.';
  }
  if (config.scoped && rawOffer !== '' && !isLessonId(rawOffer)) return 'Wähle ein gültiges Angebot.';
  const offerId = config.scoped && isLessonId(rawOffer) ? rawOffer : null;
  const { data: template, error: templateError } = await supabase.from('runa_email_templates')
    .select('event_key,purpose').eq('id', templateId).is('trashed_at', null).maybeSingle();
  if (templateError || !template) return 'Wähle eine verfügbare Vorlage.';
  if (event === 'course_rescheduled' && template.purpose !== 'transactional') return 'Wähle für Terminverschiebungen eine transaktionale Vorlage.';
  if (['kurs_google_bewertung', 'kurs_teilnahmedank'].includes(template.event_key ?? '') &&
      (event !== 'course_end' || amount < 0)) return 'Bewertungsanfrage und Dankeschön gehören nach die bestätigte Kursteilnahme.';

  const fields = { title: title.trim(), template_id: templateId, offer_id: offerId, trigger_event: event,
    condition_key: config.condition, offset_unit: unit, offset_amount: amount };
  const table = supabase.from('runa_email_schedule_rules');
  if (id !== null && (!isLessonId(id) || !Number.isSafeInteger(revision))) return 'Die Regel wurde nicht gefunden.';
  const write = id ? table.update(fields).eq('id', id).eq('revision', revision) : table.insert(fields);
  const { data, error } = await write.select('id').maybeSingle();
  if (error) return 'Die Regel konnte gerade nicht gespeichert werden.';
  if (!data) return 'Diese Regel wurde inzwischen geändert. Lade die aktuelle Fassung.';
  redirect(`${base}?meldung=gespeichert`);
}

export async function removeEmailRule(id: string, revision: number, _error: string, _form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id) || !Number.isSafeInteger(revision)) return 'Die Regel wurde nicht gefunden.';
  const { data, error } = await supabase.from('runa_email_schedule_rules').delete()
    .eq('id', id).eq('revision', revision).select('id').maybeSingle();
  if (error || !data) return 'Die Regel konnte nicht entfernt werden. Lade die aktuelle Fassung.';
  redirect(`${base}?meldung=entfernt`);
}
