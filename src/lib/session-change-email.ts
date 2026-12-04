import 'server-only';

import type { requireAdminSectionUser } from './admin-section-user';
import { bookingEmailValues } from './email-booking-preview';
import { loadEmailRuleContent } from './email-placeholder-data';
import type { EmailPlaceholder } from './email-placeholders';
import { previewRuleMessage, type PreviewRule } from './email-rule-preview';
import { emailScheduleAt } from './email-schedule';
import type { EmailDraft, EmailTemplate } from './email-template';
import { sessionChangeAccountHref, sessionChangeStates } from './session-change';

type Database = Awaited<ReturnType<typeof requireAdminSectionUser>>['supabase'];

export type SessionChangeEmailContext = {
  id: string; session_id: string; offer_id: string; title: string; location: string | null; requirements: string | null;
  changed_at: string; previous_start: string; new_start: string; new_end: string;
  booking_number: string; first_name: string | null; last_name: string | null; email: string | null;
  total_price: number | null; currency: string | null; booking_status: string; session_status: string;
  state: keyof typeof sessionChangeStates; current_change: boolean; is_test_booking: boolean; has_account: boolean;
};

export async function readSessionChangeEmailContexts(supabase: Database, sessionId: string | null, responseId: string | null, offset = 0) {
  const { data, error } = await supabase.rpc('runa_session_change_email_contexts', {
    p_session: sessionId, p_response: responseId, p_offset: offset
  });
  if (error) throw error;
  return (data ?? []) as SessionChangeEmailContext[];
}

function guestDraft(draft: EmailDraft | null) {
  if (draft?.buttonUrl === '{{kundenkonto}}') return { ...draft, buttonUrl: '', buttonLabel: '' };
  return draft;
}

export function renderSessionChangeEmail(row: SessionChangeEmailContext, template: EmailTemplate | undefined, placeholders: EmailPlaceholder[]) {
  const accountLink = row.has_account ? sessionChangeAccountHref(row.id) : undefined;
  const values = {
    ...bookingEmailValues({
      booking_number: row.booking_number, first_name: row.first_name, last_name: row.last_name,
      email: row.email, status: row.booking_status, is_test_booking: row.is_test_booking,
      reservation_expires_at: null, total_price: row.total_price, currency: row.currency
    }, { starts_at: row.new_start, ends_at: row.new_end, location: row.location, status: row.session_status },
    { title: row.title, location: row.location, requirements: row.requirements }),
    kundenkonto: accountLink
  };
  const message = previewRuleMessage(!template || row.has_account ? template : {
    ...template, draft: guestDraft(template.draft) ?? template.draft, released: guestDraft(template.released)
  }, placeholders, values);
  if (accountLink && message.content && message.content.buttonUrl.text !== accountLink
      && !message.content.body.text.split(/\s+/).includes(accountLink)) {
    message.issues.push('Füge den Platzhalter {{kundenkonto}} mit dem direkten Rückmeldelink ein.');
  }
  return message;
}

function sessionChangeTiming(row: SessionChangeEmailContext, rule: PreviewRule, now: number) {
  const dueAt = emailScheduleAt(row.changed_at, rule.offset_amount, rule.offset_unit);
  const courseStart = Date.parse(row.new_start);
  const reason = !row.current_change ? 'Eine neuere Terminänderung oder Umbuchung hat diese Rückmeldung ersetzt.'
    : row.session_status !== 'scheduled' || row.booking_status !== 'confirmed' || now >= courseStart ? 'Termin oder Buchung sind für eine Rückmeldung nicht mehr offen.'
    : row.state !== 'pending' ? 'Für diese Terminverschiebung liegt bereits eine Rückmeldung vor.'
    : !dueAt ? 'Der geplante Zeitpunkt lässt sich in Schweizer Zeit nicht berechnen.'
    : Date.parse(dueAt) >= courseStart ? 'Der geplante Zeitpunkt liegt nach dem Beginn des neuen Termins.' : null;
  return { reason, dueAt: reason ? null : dueAt, pastDue: false };
}

export async function readSessionChangeRuleMessages(supabase: Database, rows: SessionChangeEmailContext[], ruleId?: string) {
  if (rows.length === 0) return { entries: [], truncated: false };
  const query = supabase.from('runa_email_schedule_rules')
    .select('id,title,template_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
    .eq('trigger_event', 'course_rescheduled').or(`offer_id.is.null,offer_id.eq.${rows[0].offer_id}`)
    .order('title').order('id').limit(100);
  if (ruleId) query.eq('id', ruleId);
  const result = await query;
  if (result.error) throw result.error;
  const rules = (result.data ?? []) as PreviewRule[];
  if (rules.length === 0) return { entries: rows.map(row => ({ row, messages: [] })), truncated: false };
  const { templates, placeholders } = await loadEmailRuleContent(supabase, rules.map(rule => rule.template_id));
  const now = Date.now();
  return {
    truncated: (result.count ?? rules.length) > rules.length,
    entries: rows.map(row => ({
      row,
      messages: rules.map(rule => ({
        rule, ...sessionChangeTiming(row, rule, now), ...renderSessionChangeEmail(row, templates.get(rule.template_id), placeholders)
      }))
    }))
  };
}
