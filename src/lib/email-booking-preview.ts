import type { EmailSourceValues } from './email-placeholders';
import { emailScheduleAt } from './email-schedule';
import { emailPreviewDateTime, type PreviewRule } from './email-rule-preview';

const dateFormat = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long', timeZone: 'Europe/Zurich' });
const timeFormat = new Intl.DateTimeFormat('de-CH', { timeStyle: 'short', timeZone: 'Europe/Zurich' });
export const bookingEmailEvents = ['course_start', 'course_end', 'waitlist_expires'] as const;
type BookingEmailEvent = typeof bookingEmailEvents[number];

export type BookingEmailRule = PreviewRule & { trigger_event: BookingEmailEvent };

export type PreviewBooking = {
  booking_number: string | number;
  first_name: string | null; last_name: string | null; email: string | null; status: string;
  is_test_booking: boolean; reservation_expires_at: string | null; total_price: number | null; currency: string | null;
};
export type PreviewSession = { starts_at: string; ends_at: string; location: string | null; status: string };
export type PreviewOffer = { title: string; location: string | null; requirements: string | null };

function formatStamp(stamp: string | null, format: Intl.DateTimeFormat) {
  const time = stamp ? Date.parse(stamp) : NaN;
  return Number.isFinite(time) ? format.format(time) : undefined;
}

export function bookingEmailValues(booking: PreviewBooking, session: PreviewSession, offer: PreviewOffer): EmailSourceValues {
  const formatAmount = booking.total_price !== null && Number.isFinite(booking.total_price)
    && booking.currency && /^[A-Z]{3}$/.test(booking.currency)
    ? new Intl.NumberFormat('de-CH', { style: 'currency', currency: booking.currency }).format(booking.total_price)
    : undefined;
  return {
    vorname: booking.first_name ?? undefined,
    nachname: booking.last_name ?? undefined,
    kursname: offer.title,
    kursdatum: formatStamp(session.starts_at, dateFormat),
    kurszeit: formatStamp(session.starts_at, timeFormat),
    kursort: session.location?.trim() || offer.location || undefined,
    vorbereitungsinformationen: offer.requirements ?? undefined,
    reservierungsfrist: formatStamp(booking.reservation_expires_at, emailPreviewDateTime),
    betrag: formatAmount,
    kundenkonto: '/mitglieder',
    alternative_kursangebote: '/angebote'
  };
}

function bookingTrigger(
  event: BookingEmailEvent, booking: PreviewBooking, session: PreviewSession, attended: boolean, now: number
): { eventAt: string | null; reason: string | null } {
  if (session.status === 'cancelled') return { eventAt: null, reason: 'Der Termin wurde abgesagt.' };
  if (booking.status === 'cancelled') return { eventAt: null, reason: 'Die Buchung wurde storniert.' };
  if (event === 'course_start') {
    const reason = session.status !== 'scheduled' ? 'Der Termin ist nicht als geplant eingetragen.'
      : booking.status !== 'confirmed' ? 'Die Buchung ist nicht bestätigt.' : null;
    return { eventAt: reason ? null : session.starts_at, reason };
  }
  if (event === 'course_end') {
    const reason = !['scheduled', 'completed'].includes(session.status) ? 'Der Termin ist noch nicht für eine Teilnahme vorgesehen.'
      : Date.parse(session.ends_at) > now ? 'Der Termin ist noch nicht beendet.'
      : !attended ? 'Die Teilnahme wurde für diesen Termin noch nicht bestätigt.' : null;
    return { eventAt: reason ? null : session.ends_at, reason };
  }
  const expires = booking.reservation_expires_at;
  const expiry = expires ? Date.parse(expires) : NaN;
  const reason = session.status !== 'scheduled' ? 'Der Termin ist nicht als geplant eingetragen.'
    : booking.status !== 'reserved' || !Number.isFinite(expiry) || expiry <= now
      ? 'Es besteht keine offene Nachrückreservierung.' : null;
  return { eventAt: reason ? null : expires, reason };
}

export function bookingEmailTiming(
  rule: BookingEmailRule, booking: PreviewBooking, session: PreviewSession, attended: boolean, now: number
) {
  const event = bookingTrigger(rule.trigger_event, booking, session, attended, now);
  const dueAt = event.eventAt ? emailScheduleAt(event.eventAt, rule.offset_amount, rule.offset_unit) : null;
  let reason = event.reason;
  if (!reason && !dueAt) reason = 'Der geplante Zeitpunkt lässt sich in Schweizer Zeit nicht berechnen.';
  if (rule.trigger_event === 'waitlist_expires' && dueAt && event.eventAt && Date.parse(dueAt) > Date.parse(event.eventAt)) {
    reason = 'Zum berechneten Zeitpunkt wäre die Reservierung bereits abgelaufen.';
  }
  return { reason, dueAt: reason ? null : dueAt, pastDue: Boolean(dueAt && Date.parse(dueAt) < now) };
}
