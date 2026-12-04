export const paymentMethods = new Map([
  ['stripe', 'Stripe'], ['twint', 'TWINT'], ['cash', 'Bar'], ['invoice', 'Rechnung'],
  ['bank_transfer', 'Banküberweisung'], ['free', 'Kostenlos']
]);

export const paymentStatuses = new Map([
  ['unpaid', 'Unbezahlt'], ['pending', 'Ausstehend'], ['paid', 'Bezahlt'], ['partially_refunded', 'Teilweise erstattet'],
  ['refunded', 'Erstattet'], ['failed', 'Fehlgeschlagen'], ['not_required', 'Keine Zahlung nötig']
]);

export function formatBookingAmount(value: number | null, currency: string | null) {
  if (value === null || !Number.isFinite(value) || !currency || !/^[A-Z]{3}$/.test(currency)) return 'Betrag fehlt';
  return new Intl.NumberFormat('de-CH', { style: 'currency', currency }).format(value);
}
