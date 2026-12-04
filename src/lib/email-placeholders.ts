import type { EmailSegment } from './email-template';

export const emailPlaceholderSources = {
  vorname: { label: 'Kundendaten · Vorname', kind: 'text' },
  nachname: { label: 'Kundendaten · Nachname', kind: 'text' },
  kursname: { label: 'Kurs · Name', kind: 'text' },
  kursdatum: { label: 'Kurs · Datum', kind: 'text' },
  kurszeit: { label: 'Kurs · Uhrzeit', kind: 'text' },
  kursort: { label: 'Kurs · Ort', kind: 'text' },
  vorbereitungsinformationen: { label: 'Kurs · Vorbereitung', kind: 'text' },
  buchungslink: { label: 'Buchung · Persönlicher Buchungslink', kind: 'link' },
  absagelink: { label: 'Buchung · Persönlicher Absagelink', kind: 'link' },
  reservierungsfrist: { label: 'Buchung · Reservierungsfrist', kind: 'text' },
  bestellnummer: { label: 'Bestellung · Bestellnummer', kind: 'text' },
  betrag: { label: 'Zahlung · Betrag', kind: 'text' },
  zahlungslink: { label: 'Zahlung · Persönlicher Link', kind: 'link' },
  downloadlink: { label: 'Bestellung · Persönlicher Downloadlink', kind: 'link' },
  kundenkonto: { label: 'Konto · Link zum Kundenkonto', kind: 'link' },
  alternative_kursangebote: { label: 'Kurs · Alternative Angebote', kind: 'link' },
  rueckerstattungsinformationen: { label: 'Zahlung · Rückerstattungsinformationen', kind: 'text' },
  bestaetigungslink: { label: 'Konto · Persönlicher Bestätigungslink', kind: 'link' },
  passwortlink: { label: 'Konto · Persönlicher Passwortlink', kind: 'link' },
  mitgliedschaftsname: { label: 'Mitgliedschaft · Name des Pakets', kind: 'text' },
  mitgliedschaftsende: { label: 'Mitgliedschaft · Gültig bis', kind: 'text' }
} as const;

export const protectedLinkSources = new Set<PlaceholderSource>([
  'buchungslink', 'absagelink', 'zahlungslink', 'downloadlink', 'bestaetigungslink', 'passwortlink'
]);

export type PlaceholderSource = 'fixed' | keyof typeof emailPlaceholderSources;
export type PlaceholderKind = 'text' | 'link';
export type MissingBehavior = 'block' | 'replace' | 'omit';
export type EmailPlaceholder = {
  id: string; key: string; aliases: string[]; label: string; description: string; source: PlaceholderSource;
  kind: PlaceholderKind; segments: EmailSegment[]; sample: string; fixed_value: string; on_missing: MissingBehavior;
  fallback: string; builtin: boolean; archived: boolean; revision: number;
};
export type PlaceholderUsage = {
  template_id: string; title: string; segment: EmailSegment; in_draft: boolean; in_release: boolean;
  in_history: boolean; rule_titles: string[];
};

export type EmailSourceValues = Partial<Record<keyof typeof emailPlaceholderSources, string>>;
type RenderingMode = 'preview' | 'release-check' | 'delivery';

export const placeholderFields = {
  subject: { label: 'Betreff', limit: 180 },
  preheader: { label: 'Vorschautext', limit: 220 },
  body: { label: 'E-Mail-Text', limit: 16000 },
  buttonLabel: { label: 'Buttonbeschriftung', limit: 80 },
  buttonUrl: { label: 'Buttonlink', limit: 2048 }
} as const;

export type PlaceholderField = keyof typeof placeholderFields;

export function isEmailLink(value: string) {
  if (/[\s\\\u0000-\u001f\u007f]/u.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function placeholdersForSegment(items: EmailPlaceholder[], segment: EmailSegment) {
  return items.filter(item => !item.archived && (!item.segments.length || item.segments.includes(segment)));
}

export function emailPlaceholderRenderer(
  items: EmailPlaceholder[], segment: EmailSegment, mode: RenderingMode, values: EmailSourceValues = {}
) {
  const byKey = new Map<string, EmailPlaceholder>();
  for (const item of placeholdersForSegment(items, segment)) {
    for (const key of [item.key, ...item.aliases]) byKey.set(key, item);
  }
  const tokenPattern = /\{\{([^{}]*)\}\}/g;

  return (text: string) => {
    const missing = new Set<string>();
    const invalid = new Set<string>();
    let omitted = false;
    const lines: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      let hideLine = false;
      const rendered = line.replace(tokenPattern, (original, key: string) => {
        const item = byKey.get(key);
        if (!item) {
          missing.add(key || 'leer');
          return original;
        }
        const value = item.source === 'fixed'
          ? item.fixed_value || (mode === 'preview' ? item.sample : '')
          : mode === 'delivery' ? values[item.source] : item.sample;
        const replacement = value?.trim() || (item.on_missing === 'replace' ? item.fallback.trim() : '');
        if (replacement) {
          if (/[{}]{2}/.test(replacement) || item.kind === 'link' && !isEmailLink(replacement)) {
            invalid.add(key);
            return original;
          }
          return replacement;
        }
        if (item.on_missing === 'omit') {
          hideLine = true;
          return '';
        }
        missing.add(key);
        return original;
      });
      if (/[{}]{2}/.test(line.replace(tokenPattern, ''))) missing.add('unvollständig');
      if (hideLine) omitted = true;
      else lines.push(rendered);
    }
    return { text: lines.join('\n'), missing: [...missing], invalid: [...invalid], omitted };
  };
}
