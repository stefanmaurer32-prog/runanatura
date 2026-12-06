import 'server-only';

export const googleMemberCallbackPath = '/mitglieder/auth/google';

export function getGoogleMemberAuthOrigin() {
  if (process.env.RUNA_GOOGLE_SIGNIN_ENABLED !== 'true') return null;
  const candidate = process.env.RUNA_GOOGLE_AUTH_ORIGIN || process.env.RUNA_AUTH_SITE_URL;
  try {
    const url = new URL(candidate ?? '');
    const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !local) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
