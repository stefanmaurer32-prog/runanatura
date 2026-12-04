import type { EmailSourceValues } from './email-placeholders';
import { emailScheduleAt, type OrderEmailEvent } from './email-schedule';
import type { PreviewRule } from './email-rule-preview';
import { formatPrice } from './public-offers';
import type { DigitalOrder } from './runa-digital-orders';

export type OrderEmailRule = PreviewRule & { trigger_event: OrderEmailEvent };
export type OrderEmailSource = Pick<DigitalOrder, 'id' | 'price_rappen' | 'requested_at' | 'state'> & { resolved_at: string | null };
type OrderCustomer = { first_name: string | null; last_name: string | null };

export function orderEmailValues(order: OrderEmailSource, customer: OrderCustomer | null): EmailSourceValues {
  return {
    bestellnummer: order.id,
    betrag: formatPrice(order.price_rappen / 100),
    vorname: customer?.first_name ?? undefined,
    nachname: customer?.last_name ?? undefined,
    kundenkonto: '/mitglieder/bestellungen'
  };
}

const expectedState = { order_placed: 'requested', order_paid: 'completed', order_cancelled: 'cancelled' } as const;
const stateMismatch = {
  order_placed: 'Die Bestellanfrage ist bereits abgeschlossen.',
  order_paid: 'Der Zahlungseingang ist noch nicht bestätigt.',
  order_cancelled: 'Die Bestellanfrage wurde nicht geschlossen.'
} as const;

export function orderEmailTiming(rule: OrderEmailRule, order: OrderEmailSource, now: number) {
  const sourceTime = rule.trigger_event === 'order_placed' ? order.requested_at : order.resolved_at;
  const reason = order.state !== expectedState[rule.trigger_event] ? stateMismatch[rule.trigger_event]
    : rule.offset_amount < 0 ? 'Eine Bestellnachricht kann frühestens beim Ereignis fällig werden.' : null;
  if (reason) return { reason, dueAt: null, pastDue: false };
  const dueAt = sourceTime ? emailScheduleAt(sourceTime, rule.offset_amount, rule.offset_unit) : null;
  return dueAt
    ? { reason: null, dueAt, pastDue: Date.parse(dueAt) < now }
    : { reason: 'Der gespeicherte Ereigniszeitpunkt fehlt oder lässt sich nicht berechnen.', dueAt: null, pastDue: false };
}
