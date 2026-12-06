export const profileFields = [
  { name: 'first_name', label: 'Vorname', autoComplete: 'given-name', max: 80 },
  { name: 'last_name', label: 'Nachname', autoComplete: 'family-name', max: 80 },
  { name: 'phone', label: 'Telefon', autoComplete: 'tel', max: 40 },
  { name: 'street', label: 'Strasse und Hausnummer', autoComplete: 'street-address', max: 140 },
  { name: 'postal_code', label: 'Postleitzahl', autoComplete: 'postal-code', max: 16 },
  { name: 'city', label: 'Ort', autoComplete: 'address-level2', max: 100 },
  { name: 'country', label: 'Land', autoComplete: 'country-name', max: 100 }
] as const;

export function profileToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function validBirthday(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) || value > profileToday()) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
