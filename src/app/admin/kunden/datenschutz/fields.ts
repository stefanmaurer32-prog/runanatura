export const path = '/admin/kunden/datenschutz';

export const kinds: Record<string, string> = {
  access: 'Auskunft', rectification: 'Berichtigung', erasure: 'Löschung',
  restriction: 'Einschränkung', withdrawal: 'Widerruf', portability: 'Datenherausgabe',
  account_closure: 'Kontolöschung', marketing_opt_out: 'Marketing-Abmeldung',
};
export const channels: Record<string, string> = {
  email: 'E-Mail', phone: 'Telefon', letter: 'Brief', in_person: 'Persönlich',
};
export const statuses: Record<string, string> = {
  received: 'Eingegangen', in_review: 'In Bearbeitung', closed: 'Abgeschlossen',
};

export function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export function validDate(value: string) {
  if (!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validId(value: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

export const identityMethods: Record<string, string> = {
  account: 'Bestehendes Kundenkonto geprüft',
  known_email: 'Bereits bekannte E-Mail-Adresse bestätigt',
  manual: 'Identität manuell geprüft',
  representation: 'Identität und Vollmacht der Vertretung geprüft',
};

export function privacyIntakeChannel(channel: string) {
  if (channel === 'account') return 'Mein Konto';
  if (channel === 'public_form') return 'Öffentliches Formular';
  return Object.hasOwn(channels, channel) ? channels[channel] : '';
}

export function readPrivacyReference(value: string) {
  const digits = /^(?:vorgang\s+)?#?\s*([0-9]{1,19})$/i.exec(value.trim())?.[1];
  if (!digits) return null;
  const reference = digits.replace(/^0+/, '');
  if (!reference || (reference.length === 19 && reference > '9223372036854775807')) return null;
  return reference;
}

export const caseViews = [
  { key: 'offen', label: 'Offen' },
  { key: 'heute', label: 'Heute fällig' },
  { key: 'ueberfaellig', label: 'Überfällig' },
  { key: 'archiv', label: 'Abgeschlossen' },
] as const;

export function privacyReturnContext(query: { fall?: string; ansicht?: string; seite?: string; notizen?: string }) {
  const params = new URLSearchParams();
  if (query.fall && validId(query.fall)) params.set('fall', query.fall);
  if (query.ansicht && caseViews.some(view => view.key === query.ansicht)) params.set('ansicht', query.ansicht);
  for (const key of ['seite', 'notizen'] as const) {
    const value = query[key];
    if (value && /^[1-9][0-9]{0,3}$/.test(value)) params.set(key, value);
  }
  return params;
}
