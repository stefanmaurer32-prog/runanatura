const profileFields = [
  ['first_name', 'Vorname'],
  ['last_name', 'Nachname'],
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
    return value ? [`${label}: ${value}`] : [];
  });
  return lines.length ? ['Stammdaten aus dem verknüpften Kundenprofil', ...lines].join('\n') : '';
}
