export const segments = {
  kurse: 'Kurse & Workshops', shop: 'Shop', mitglieder: 'Mitgliederbereich',
  coaching: 'Einzelcoaching', eigene: 'Eigene Vorlagen'
} as const;

export type EmailSegment = keyof typeof segments;
export type EmailPurpose = 'transactional' | 'marketing';
export type EmailDraft = {
  title: string; subject: string; preheader: string; body: string;
  senderName: string; replyTo: string; buttonLabel: string; buttonUrl: string;
  showLogo: boolean; imageUrl: string; accent: string; font: string;
};

export type EmailTemplate = {
  id: string; segment: EmailSegment; event_key: string | null; purpose: EmailPurpose; draft: EmailDraft;
  released: EmailDraft | null; revision: number; trashed_at: string | null;
};

export const blankDraft: EmailDraft = {
  title: '', subject: '', preheader: '', body: '', senderName: 'Fabienne von Runa Natura', replyTo: '',
  buttonLabel: '', buttonUrl: '', imageUrl: '', showLogo: true, accent: '#465d34', font: 'comfortaa'
};

export const emailFonts = { comfortaa: 'Comfortaa', system: 'Systemschrift', georgia: 'Georgia' } as const;

const demoUrl = 'https://beispiel.example';
export const placeholders = {
  vorname: 'Lina', nachname: 'Muster', kursname: 'Ein Morgen im Wald', kursdatum: '12. Juni 2027',
  kurszeit: '09.30 Uhr', kursort: 'Naturatelier, Herisau', vorbereitungsinformationen: 'Bring bitte wetterfeste Kleidung und etwas zu trinken mit.',
  buchungslink: `${demoUrl}/platz-bestaetigen`, absagelink: `${demoUrl}/platz-freigeben`, reservierungsfrist: '5. Juni 2027 um 18.00 Uhr',
  bestellnummer: 'RN-1005', betrag: 'CHF 45.00', zahlungslink: `${demoUrl}/zahlung`, downloadlink: `${demoUrl}/download`,
  kundenkonto: `${demoUrl}/mitglieder`, alternative_kursangebote: `${demoUrl}/angebote`,
  rueckerstattungsinformationen: 'Wir informieren dich persönlich über die Bearbeitung deiner Buchung.',
  bestaetigungslink: `${demoUrl}/konto-bestaetigen`, passwortlink: `${demoUrl}/passwort-setzen`,
  google_bewertungslink: 'https://search.google.com/local/writereview?placeid=BEISPIEL',
  dankeschoen_text: 'eine geführte Meditation', dankeschoen_link: `${demoUrl}/dankeschoen`
} as const;

export type EmailPlaceholder = keyof typeof placeholders;
type EmailValues = Partial<Record<EmailPlaceholder, string>>;
const tokenPattern = /\{\{([^{}]*)\}\}/g;

export function renderEmailText(text: string, values: EmailValues) {
  const missing = new Set<string>();
  const rendered = text.replace(tokenPattern, (original, key: string) => {
    const value = Object.hasOwn(placeholders, key) && Object.hasOwn(values, key)
      ? values[key as EmailPlaceholder]
      : undefined;
    if (typeof value === 'string') return value;
    missing.add(key || 'leer');
    return original;
  });
  if (/[{}]{2}/.test(text.replace(tokenPattern, ''))) missing.add('unvollständig');
  return { text: rendered, missing: [...missing] };
}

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

export function safeEmailPreviewImage(value: string) {
  if (!value || !isEmailLink(value)) return undefined;
  if (value.startsWith('/images/')) return value;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || !value.startsWith(`${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/`)) return undefined;
  return value;
}

function emailField(form: FormData, name: string, limit: number) {
  const value = form.get(name);
  if (typeof value !== 'string' || value.length > limit || value.includes('\u0000')) return null;
  return value.trim();
}

export function readEmailDraft(form: FormData): EmailDraft | string {
  const title = emailField(form, 'title', 120);
  const subject = emailField(form, 'subject', 180);
  const preheader = emailField(form, 'preheader', 220);
  const body = emailField(form, 'body', 16000);
  const senderName = emailField(form, 'senderName', 120);
  const replyTo = emailField(form, 'replyTo', 254);
  const buttonLabel = emailField(form, 'buttonLabel', 80);
  const buttonUrl = emailField(form, 'buttonUrl', 2048);
  const imageUrl = emailField(form, 'imageUrl', 2048);
  const accent = emailField(form, 'accent', 7);
  const font = emailField(form, 'font', 16);
  if (!title || subject === null || preheader === null || body === null || senderName === null || replyTo === null
      || buttonLabel === null || buttonUrl === null || imageUrl === null || !accent || !/^#[0-9a-f]{6}$/i.test(accent)
      || !font || !Object.hasOwn(emailFonts, font)) return 'Prüfe die Bezeichnung, Feldlängen und Gestaltung.';
  if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) return 'Prüfe die Antwortadresse.';
  if ([title, subject, preheader, senderName, buttonLabel].some(value => /[\r\n]/.test(value))) return 'Entferne Zeilenumbrüche aus den einzeiligen Feldern.';
  if (imageUrl && !safeEmailPreviewImage(imageUrl)) return 'Wähle ein Bild aus deiner Runa-Natura-Medienbibliothek.';
  return { title, subject, preheader, body, senderName, replyTo, buttonLabel, buttonUrl, imageUrl,
    showLogo: form.get('showLogo') === 'on', accent, font };
}

export function emailReleaseIssues(draft: EmailDraft) {
  const issues: string[] = [];
  if (!draft.subject || !draft.body || !draft.senderName) issues.push('Betreff, Text und Absendername sind erforderlich.');
  const rendered = [draft.subject, draft.preheader, draft.body, draft.buttonLabel, draft.buttonUrl]
    .map(value => renderEmailText(value, placeholders));
  const missing = [...new Set(rendered.flatMap(field => field.missing))];
  if (missing.length) issues.push(`Prüfe diese Platzhalter: ${missing.join(', ')}.`);
  const buttonLink = renderEmailText(draft.buttonUrl, placeholders);
  if (draft.buttonLabel && !isEmailLink(buttonLink.text) || !draft.buttonLabel && draft.buttonUrl) {
    issues.push('Der Button braucht eine Beschriftung und einen gültigen HTTPS-Link oder eine Seitenadresse.');
  }
  return issues;
}
