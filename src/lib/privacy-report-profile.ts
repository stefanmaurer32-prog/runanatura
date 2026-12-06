const profileFields = [
  ['first_name', 'Vorname'],
  ['last_name', 'Nachname'],
  ['account_email', 'Konto-E-Mail'],
  ['registered_on', 'Registrierungsdatum'],
  ['birth_date', 'Geburtstag'],
  ['phone', 'Telefon'],
  ['street', 'Strasse'],
  ['postal_code', 'Postleitzahl'],
  ['city', 'Ort'],
  ['country', 'Land'],
] as const;

export function privacyReportProfile(profile: unknown): string {
  if (!profile || typeof profile !== 'object') return '';
  const values = profile as Record<string, unknown>;
  const lines = profileFields.flatMap(([key, label]) => {
    const raw = values[key];
    const value = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
    if (!value) return [];
    const display = (key === 'registered_on' || key === 'birth_date') && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.split('-').reverse().join('.') : value;
    return [`${label}: ${display}`];
  });
  return lines.length ? ['Stammdaten aus dem verknüpften Kundenkonto', ...lines].join('\n') : '';
}
