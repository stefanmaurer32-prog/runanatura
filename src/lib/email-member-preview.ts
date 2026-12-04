import type { EmailSourceValues } from './email-placeholders';
import { emailPreviewDateTime, type PreviewRule } from './email-rule-preview';
import { emailScheduleAt, type MemberEmailEvent } from './email-schedule';
import type { PackageAssignment } from './runa-memberships';

export type EmailPreviewAccount = {
  user_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  confirmed_at: string | null;
  has_access: boolean;
};
export type EmailPreviewMembership = Pick<PackageAssignment, 'starts_at' | 'expires_at' | 'revoked_at'> & { name: string };
export type MemberEmailRule = PreviewRule & { trigger_event: MemberEmailEvent };

export function memberEmailValues(account: EmailPreviewAccount, membership: EmailPreviewMembership | null): EmailSourceValues {
  return {
    vorname: account.first_name ?? undefined,
    nachname: account.last_name ?? undefined,
    kundenkonto: membership ? '/mitglieder/mitgliedschaften' : '/mitglieder',
    mitgliedschaftsname: membership?.name,
    mitgliedschaftsende: membership?.expires_at ? emailPreviewDateTime.format(new Date(membership.expires_at)) : undefined
  };
}

function memberEvent(event: MemberEmailEvent, account: EmailPreviewAccount, membership: EmailPreviewMembership | null, now: number) {
  if (!account.confirmed_at) return { reason: 'Die E-Mail-Adresse ist noch nicht bestätigt.', at: null };
  if (event === 'member_confirmed') {
    if (!account.has_access) return { reason: 'Der Zugang zum Mitgliederbereich ist noch nicht aktiviert.', at: null };
    return { reason: null, at: account.confirmed_at };
  }
  if (!membership) return { reason: 'Für dieses Konto ist kein Paket ausgewählt.', at: null };
  if (event === 'membership_revoked') return membership.revoked_at
    ? { reason: null, at: membership.revoked_at }
    : { reason: 'Der Paketzugang wurde nicht entzogen.', at: null };
  if (!account.has_access) return { reason: 'Der Zugang zum Mitgliederbereich ist noch nicht aktiviert.', at: null };
  if (membership.revoked_at) return { reason: 'Der Paketzugang wurde entzogen.', at: null };
  if (membership.expires_at && Date.parse(membership.expires_at) <= now) {
    return { reason: 'Die Mitgliedschaft ist bereits abgelaufen.', at: null };
  }
  if (event === 'membership_started') return { reason: null, at: membership.starts_at };
  if (!membership.expires_at) return { reason: 'Für diese Mitgliedschaft ist kein Ablaufdatum hinterlegt.', at: null };
  return { reason: null, at: membership.expires_at };
}

export function memberEmailTiming(rule: MemberEmailRule, account: EmailPreviewAccount, membership: EmailPreviewMembership | null, now: number) {
  const event = memberEvent(rule.trigger_event, account, membership, now);
  if (event.reason || !event.at) return { reason: event.reason, dueAt: null, pastDue: false };
  if (rule.trigger_event === 'member_confirmed' && rule.offset_amount < 0) {
    return { reason: 'Eine Kontonachricht kann frühestens bei der Bestätigung fällig werden.', dueAt: null, pastDue: false };
  }
  const dueAt = emailScheduleAt(event.at, rule.offset_amount, rule.offset_unit);
  if (!dueAt) return { reason: 'Der geplante Zeitpunkt lässt sich in Schweizer Zeit nicht berechnen.', dueAt: null, pastDue: false };
  const due = Date.parse(dueAt);
  if (membership && rule.trigger_event === 'membership_expiring' && due < Date.parse(membership.starts_at)) {
    return { reason: 'Die Erinnerung läge vor dem Beginn der Mitgliedschaft.', dueAt: null, pastDue: false };
  }
  if (rule.trigger_event === 'membership_started' && membership?.expires_at && due >= Date.parse(membership.expires_at)) {
    return { reason: 'Zum berechneten Zeitpunkt wäre die Mitgliedschaft bereits abgelaufen.', dueAt: null, pastDue: false };
  }
  return { reason: null, dueAt, pastDue: due < now };
}
