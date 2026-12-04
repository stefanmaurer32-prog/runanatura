import { emailPlaceholderRenderer, isEmailLink, placeholderFields, type EmailPlaceholder } from './email-placeholders';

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

export function renderEmailDraft(draft: EmailDraft, render: ReturnType<typeof emailPlaceholderRenderer>) {
  const subject = render(draft.subject);
  const preheader = render(draft.preheader);
  const body = render(draft.body);
  const buttonLabel = render(draft.buttonLabel);
  const buttonUrl = render(draft.buttonUrl);
  return {
    subject, preheader, body, buttonLabel, buttonUrl,
    buttonVisible: Boolean(buttonLabel.text && !buttonLabel.omitted && !buttonUrl.omitted)
  };
}

export function emailDraftIssues(draft: EmailDraft, content: ReturnType<typeof renderEmailDraft>) {
  const issues: string[] = [];
  const { subject, body, buttonLabel, buttonUrl } = content;
  const rendered = Object.keys(placeholderFields).map(key => {
    const field = key as keyof typeof placeholderFields;
    return { field, ...content[field] };
  });
  if (!subject.text.trim() || !body.text.trim() || !draft.senderName) issues.push('Betreff, Text und Absendername sind erforderlich.');
  const missing = [...new Set(rendered.flatMap(result => result.missing))];
  if (missing.length) issues.push(`Prüfe diese Platzhalter: ${missing.join(', ')}.`);
  const invalid = [...new Set(rendered.flatMap(result => result.invalid))];
  if (invalid.length) issues.push(`Ungültige Platzhalterwerte: ${invalid.join(', ')}.`);
  const longFields = rendered.filter(result => result.text.length > placeholderFields[result.field].limit
    || result.field !== 'body' && /[\r\n]/.test(result.text));
  if (longFields.length) issues.push(`Länge oder Zeilenumbrüche prüfen: ${longFields.map(result => placeholderFields[result.field].label).join(', ')}.`);
  if (!buttonLabel.omitted && !buttonUrl.omitted &&
      (buttonLabel.text ? !isEmailLink(buttonUrl.text) : Boolean(buttonUrl.text))) {
    issues.push('Der Button braucht eine Beschriftung und einen gültigen HTTPS-Link oder eine Seitenadresse.');
  }
  return issues;
}

export function emailReleaseIssues(draft: EmailDraft, placeholders: EmailPlaceholder[], segment: EmailSegment) {
  return emailDraftIssues(draft, renderEmailDraft(draft, emailPlaceholderRenderer(placeholders, segment, 'release-check')));
}
