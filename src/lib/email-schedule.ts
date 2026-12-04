import { formatZurichLocalTime, parseZurichLocalTime } from './zurich-local-time';

export const ruleEvents = {
  course_start: { label: 'Kursbeginn', condition: 'booking_confirmed', conditionLabel: 'Buchung bestätigt', scoped: true },
  course_end: { label: 'Kursende', condition: 'participation_confirmed', conditionLabel: 'Teilnahme bestätigt', scoped: true },
  waitlist_expires: { label: 'Nachrückfrist endet', condition: 'reservation_open', conditionLabel: 'Reservierung weiterhin offen', scoped: true },
  order_placed: { label: 'Bestellung erfasst', condition: 'order_open', conditionLabel: 'Bestellung noch offen', scoped: false },
  order_paid: { label: 'Zahlung bestätigt', condition: 'order_completed', conditionLabel: 'Zugang freigeschaltet', scoped: false },
  order_cancelled: { label: 'Bestellung storniert', condition: 'order_cancelled', conditionLabel: 'Bestellung geschlossen', scoped: false },
  member_confirmed: { label: 'Konto bestätigt', condition: 'account_confirmed', conditionLabel: 'Konto bestätigt', scoped: false }
} as const;

export const offsetUnits = { minutes: 'Minuten', hours: 'Stunden', days: 'Tage' } as const;
export type RuleEvent = keyof typeof ruleEvents;
export type OffsetUnit = keyof typeof offsetUnits;
export const orderEmailEvents = ['order_placed', 'order_paid', 'order_cancelled'] as const;
export type OrderEmailEvent = typeof orderEmailEvents[number];

export function usesOrderResolution(event: RuleEvent) {
  return event === 'order_paid' || event === 'order_cancelled';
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
