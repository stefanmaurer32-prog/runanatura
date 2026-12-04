import { formatZurichLocalTime, parseZurichLocalTime } from './zurich-local-time';

export const ruleEvents = {
  course_start: { label: 'Kursbeginn', condition: 'booking_confirmed', conditionLabel: 'Buchung bestätigt', scoped: true },
  course_end: { label: 'Kursende', condition: 'participation_confirmed', conditionLabel: 'Teilnahme bestätigt', scoped: true },
  course_rescheduled: { label: 'Termin verschoben', condition: 'session_response_pending', conditionLabel: 'Rückmeldung zum neuen Termin offen', scoped: true },
  waitlist_expires: { label: 'Nachrückfrist endet', condition: 'reservation_open', conditionLabel: 'Reservierung weiterhin offen', scoped: true },
  order_placed: { label: 'Bestellung erfasst', condition: 'order_open', conditionLabel: 'Bestellung noch offen', scoped: false },
  order_paid: { label: 'Zahlung bestätigt', condition: 'order_completed', conditionLabel: 'Zugang freigeschaltet', scoped: false },
  order_cancelled: { label: 'Bestellung storniert', condition: 'order_cancelled', conditionLabel: 'Bestellung geschlossen', scoped: false },
  member_confirmed: { label: 'Konto bestätigt', condition: 'account_confirmed', conditionLabel: 'Konto bestätigt', scoped: false },
  membership_started: { label: 'Mitgliedschaft beginnt', condition: 'membership_active', conditionLabel: 'Mitgliedschaft aktiv', scoped: false },
  membership_expiring: { label: 'Mitgliedschaft läuft ab', condition: 'membership_ends', conditionLabel: 'Aktive Mitgliedschaft mit Ablaufdatum', scoped: false },
  membership_revoked: { label: 'Paketzugang entzogen', condition: 'membership_revoked', conditionLabel: 'Paketzugang entzogen', scoped: false }
} as const;

export const offsetUnits = { minutes: 'Minuten', hours: 'Stunden', days: 'Tage' } as const;
export type RuleEvent = keyof typeof ruleEvents;
export type OffsetUnit = keyof typeof offsetUnits;
export const orderEmailEvents = ['order_placed', 'order_paid', 'order_cancelled'] as const;
export type OrderEmailEvent = typeof orderEmailEvents[number];

export const membershipEmailEvents = ['membership_started', 'membership_expiring', 'membership_revoked'] as const;
export type MemberEmailEvent = 'member_confirmed' | typeof membershipEmailEvents[number];

export function allowsRuleDirection(event: RuleEvent, direction: number) {
  if (event === 'membership_expiring') return direction <= 0;
  if (['order_paid', 'order_cancelled', 'membership_started', 'membership_revoked', 'course_rescheduled'].includes(event)) return direction >= 0;
  return true;
}

export function emailScheduleTime(eventLocal: string, offset: number, unit: OffsetUnit) {
  const eventAt = parseZurichLocalTime(eventLocal);
  const scheduledAt = eventAt ? emailScheduleAt(eventAt, offset, unit) : null;
  return scheduledAt ? formatZurichLocalTime(scheduledAt) : null;
}

export function emailScheduleAt(eventAt: string, offset: number, unit: OffsetUnit) {
  const stamp = Date.parse(eventAt);
  if (!Number.isFinite(stamp) || !Number.isInteger(offset) || Math.abs(offset) > 365) return null;
  if (!offset) return new Date(stamp).toISOString();
  if (unit === 'days') {
    const local = formatZurichLocalTime(eventAt);
    const target = new Date(Date.parse(local + ':00Z') + offset * 86_400_000);
    return parseZurichLocalTime(target.toISOString().slice(0, 16)) || null;
  }
  const duration = unit === 'hours' ? 3_600_000 : 60_000;
  return new Date(stamp + offset * duration).toISOString();
}

export function offsetLabel(amount: number, unit: OffsetUnit) {
  if (!amount) return 'Beim Ereignis';
  return `${Math.abs(amount)} ${offsetUnits[unit]} ${amount < 0 ? 'vorher' : 'danach'}`;
}
