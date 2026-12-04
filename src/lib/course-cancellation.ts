export const cancellationTemplates = {
  kurs_absage: 'Allgemeine Kursabsage',
  kurs_absage_mindestanzahl: 'Absage bei zu wenigen Anmeldungen'
} as const;

export const cancellationBookingStatuses = new Map([
  ['confirmed', 'Bestätigt'], ['pending', 'Offen'], ['reserved', 'Reserviert'], ['waitlisted', 'Warteliste'],
  ['cancelled', 'Storniert'], ['completed', 'Abgeschlossen'], ['no_show', 'Nicht teilgenommen'], ['expired', 'Abgelaufen']
]);

export function canPreviewCourseCancellation(sessionStatus: string, bookingStatus: string, isTest: boolean) {
  return !isTest && ['scheduled', 'cancelled'].includes(sessionStatus)
    && ['confirmed', 'pending', 'reserved', 'waitlisted'].includes(bookingStatus);
}

export function courseCancellationPaymentInfo(paymentStatus: string) {
  if (paymentStatus === 'paid') {
    return 'Wir prüfen die bezahlte Buchung und informieren dich persönlich über die Bearbeitung der Rückerstattung.';
  }
  if (paymentStatus === 'partially_refunded') {
    return 'In deiner Buchung ist eine Teilrückerstattung vermerkt. Wir prüfen die weitere Bearbeitung und melden uns bei dir.';
  }
  if (paymentStatus === 'refunded') {
    return 'In deiner Buchung ist eine Rückerstattung vermerkt. Wenn du dazu Fragen hast, melde dich gerne bei mir.';
  }
  if (paymentStatus === 'pending') {
    return 'Wir klären, ob die Zahlung bereits eingegangen ist, und informieren dich über die weiteren Schritte.';
  }
  if (paymentStatus === 'not_required') return 'Für diese Buchung war keine Zahlung erforderlich.';
  return 'Falls bei deiner Buchung noch etwas offen ist, melde ich mich persönlich bei dir.';
}
