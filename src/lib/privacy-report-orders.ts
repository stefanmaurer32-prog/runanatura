import { periodLabels, type BillingPeriod } from './membership-pricing';
import { orderKindLabel, orderPrice, orderStateLabel, readOrderKind } from './runa-digital-orders';

export function privacyReportOrders(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const order = entry as Record<string, unknown>;
    const title = typeof order.item_title === 'string' ? order.item_title.replace(/\s+/g, ' ').trim() : '';
    const kind = readOrderKind(order.item_kind);
    const state = typeof order.state === 'string' && Object.hasOwn(orderStateLabel, order.state)
      ? orderStateLabel[order.state as keyof typeof orderStateLabel] : '';
    const day = typeof order.requested_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(order.requested_on)
      ? order.requested_on.split('-').reverse().join('.') : '';
    const period = order.billing_period;
    const billing = typeof period === 'string' && Object.hasOwn(periodLabels, period)
      ? period as BillingPeriod : null;
    const price = typeof order.price_rappen === 'number' && Number.isFinite(order.price_rappen)
      ? orderPrice({ item_title: title, price_rappen: order.price_rappen, billing_period: billing }) : '';
    const label = title ? `Digitale Bestellung · ${title}` : 'Digitale Bestellung';
    const lines = [
      label,
      typeof order.id === 'string' && `Bestellreferenz: ${order.id}`,
      kind && `Art: ${orderKindLabel(kind)}`,
      day && `Bestelldatum: ${day}`,
      state && `Status: ${state}`,
      price && `Preis: ${price}`,
      typeof order.customer_email === 'string' && order.customer_email && `Erfasste E-Mail: ${order.customer_email}`,
    ];
    return [{ title: label, text: lines.filter(Boolean).join('\n') }];
  });
}
