import { isLessonId } from './course-curriculum';
import type { EmailRuleMessage } from './email-rule-preview';

export const emailTestQueuePath = '/admin/e-mail/testwarteschlange/uebersicht';
export const sessionChangeEmailQueuePath = `${emailTestQueuePath}?terminwechsel=1`;

export function bookingEmailTestQueuePath(bookingId: string) {
  return `${emailTestQueuePath}?buchung=${bookingId}`;
}

export const queueKinds = {
  booking: 'Buchung', order: 'Bestellanfrage', account: 'Konto', membership: 'Mitgliedschaft', session_change: 'Terminverschiebung'
} as const;
type QueueKind = keyof typeof queueKinds;
export type EmailTestContext = { kind: QueueKind; contextId: string; packageId: string | null };

export const queueResults = {
  ready: 'Im Test einplanbar',
  source_unavailable: 'Die Buchung, Bestellung oder Freischaltung ist nicht mehr verfügbar.',
  rule_unavailable: 'Die Versandregel wurde entfernt oder passt nicht mehr zu diesem Vorgang.',
  test_booking: 'Die Buchung ist als Testbuchung markiert.',
  event_unavailable: 'Die Bedingung der Versandregel ist derzeit nicht erfüllt.',
  past_due: 'Der berechnete Zeitpunkt ist bereits verstrichen.',
  recipient_missing: 'Es ist keine gültige Empfängeradresse hinterlegt.',
  template_missing: 'Die Vorlage ist nicht verfügbar.',
  draft_only: 'Die Vorlage liegt als Entwurf vor.',
  marketing: 'Die Marketing-Einwilligung ist noch nicht geprüft.',
  placeholder_issues: 'Die Vorlage enthält fehlende oder ungültige Angaben.'
} as const;
export type EmailTestResult = keyof typeof queueResults;
export type EmailTestQueueRow = {
  id: string; context_kind: QueueKind; context_id: string; package_id: string | null; rule_id: string;
  result_code: EmailTestResult; due_at: string | null; checked_at: string;
};

export function readEmailTestContext(kind: unknown, contextId: unknown, packageId: unknown): EmailTestContext | null {
  if (typeof kind !== 'string' || !Object.hasOwn(queueKinds, kind) || !isLessonId(contextId)
      || (kind === 'membership' ? !isLessonId(packageId) : packageId !== null)) return null;
  return { kind: kind as QueueKind, contextId, packageId: isLessonId(packageId) ? packageId : null };
}

export function emailTestPreviewPath({ kind, contextId, packageId }: EmailTestContext) {
  if (kind === 'booking') return `/admin/e-mail/vorschau/${contextId}`;
  if (kind === 'order') return `/admin/bestellungen/vorschau/${contextId}`;
  if (kind === 'session_change') return `/admin/e-mail/vorschau/${contextId}/terminwechsel`;
  return `/admin/mitgliedschaften/vorschau/${contextId}${packageId ? `?paket=${packageId}` : ''}`;
}

export function classifyEmailTest(message: EmailRuleMessage, hasRecipient: boolean, testBooking: boolean): EmailTestResult {
  if (testBooking) return 'test_booking';
  if (message.reason || !message.dueAt) return 'event_unavailable';
  if (message.pastDue) return 'past_due';
  if (!hasRecipient) return 'recipient_missing';
  if (!message.template || message.template.trashed_at) return 'template_missing';
  if (!message.isReleased) return 'draft_only';
  if (message.template.purpose === 'marketing') return 'marketing';
  if (message.issues.length) return 'placeholder_issues';
  return 'ready';
}
