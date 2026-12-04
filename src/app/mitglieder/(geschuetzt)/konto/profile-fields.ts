export const profileFields = [
  { name: 'first_name', label: 'Vorname', autoComplete: 'given-name', max: 80 },
  { name: 'last_name', label: 'Nachname', autoComplete: 'family-name', max: 80 },
  { name: 'phone', label: 'Telefon', autoComplete: 'tel', max: 40 },
  { name: 'street', label: 'Strasse und Hausnummer', autoComplete: 'street-address', max: 140 },
  { name: 'postal_code', label: 'Postleitzahl', autoComplete: 'postal-code', max: 16 },
  { name: 'city', label: 'Ort', autoComplete: 'address-level2', max: 100 },
  { name: 'country', label: 'Land', autoComplete: 'country-name', max: 100 }
] as const;
