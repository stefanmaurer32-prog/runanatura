const bookingFields = [
  ['offer_title', 'Angebot'],
  ['session_on', 'Termin'],
  ['first_name', 'Vorname'],
  ['last_name', 'Nachname'],
  ['email', 'Bei der Buchung erfasste E-Mail'],
  ['participants', 'Teilnehmende'],
  ['status', 'Buchungsstatus'],
  ['total_price', 'Gesamtpreis'],
  ['currency', 'Währung'],
  ['payment_status', 'Zahlungsstatus'],
] as const;

function fieldText(input: unknown): string {
  if (typeof input === 'number' && Number.isFinite(input)) return String(input);
  return typeof input === 'string' ? input.replace(/\s+/g, ' ').trim() : '';
}

export function privacyReportBookings(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    const number = fieldText(item.booking_number);
    const title = number ? `Buchung ${number}` : 'Buchung ohne Nummer';
    const fields = bookingFields.flatMap(([field, label]) => {
      const value = fieldText(item[field]);
      if (!value) return [];
      const display = field === 'session_on' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? value.split('-').reverse().join('.') : value;
      return [`${label}: ${display}`];
    });
    return [{ title, text: [title, ...fields].join('\n') }];
  });
}
