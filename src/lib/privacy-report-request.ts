const requestFields = [
  ['first_name', 'Vorname'],
  ['last_name', 'Nachname'],
  ['contact_email', 'Kontakt-E-Mail'],
  ['received_on', 'Eingangsdatum'],
] as const;

export function privacyReportRequest(input: unknown, intakeLabel: string) {
  if (!input || typeof input !== 'object') return [];
  const request = input as Record<string, unknown>;
  const title = 'Angaben aus dem Auskunftsbegehren';
  const fields = requestFields.flatMap(([key, label]) => {
    const raw = request[key];
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const value = key === 'received_on' && /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? raw.split('-').reverse().join('.') : raw.replace(/\s+/g, ' ').trim();
    return [`${label}: ${value}`];
  });
  const lines = [title, ...fields];
  if (typeof request.contact_address === 'string' && request.contact_address.trim()) {
    lines.push(`Anschrift:\n${request.contact_address.trim()}`);
  }
  if (intakeLabel) lines.push(`Eingangskanal: ${intakeLabel}`);
  if (typeof request.request_message === 'string' && request.request_message.trim()) {
    lines.push(`Bemerkungen zum Begehren:\n${request.request_message}`);
  }
  return [{ title, text: lines.join('\n') }];
}
