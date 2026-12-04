import 'server-only';

import { getCurrentLegalDocuments } from './legal-documents';

export function getMemberAuthOrigin() {
  if (process.env.RUNA_PUBLIC_REGISTRATION_ENABLED !== 'true') return null;
  try {
    const url = new URL(process.env.RUNA_AUTH_SITE_URL ?? '');
    const localTest = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !localTest) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export async function getRegistrationDocuments() {
  const { production_ready, agb, privacy } = await getCurrentLegalDocuments();
  return production_ready && agb && privacy ? { terms: agb, privacy } : null;
}

export function readMemberEmail(value: FormDataEntryValue | null) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : null;
}

export function readMemberPassword(form: FormData) {
  const password = form.get('password');
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Wähle ein Passwort mit mindestens 12 Zeichen und höchstens 72 Bytes.' } as const;
  }
  if (password !== form.get('passwordConfirmation')) {
    return { error: 'Die beiden Passwörter stimmen nicht überein.' } as const;
  }
  return { password } as const;
}

export const recoveryCookie = 'runa-password-recovery';
