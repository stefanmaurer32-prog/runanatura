import type { User } from '@supabase/supabase-js';

export const adminSecurityPath = '/admin/kontosicherheit';
export const memberSecurityPath = '/mitglieder/kontosicherheit';

export function verifiedAuthenticatorFactors(user: User) {
  return (user.factors ?? []).filter(factor => factor.factor_type === 'totp' && factor.status === 'verified');
}

const publicMemberPaths = ['/mitglieder/anmelden', '/mitglieder/registrieren', '/mitglieder/einladung',
  '/mitglieder/auth', '/mitglieder/passwort-setzen', '/mitglieder/passwort-vergessen', memberSecurityPath];

export function securityRouteFor(path: string) {
  if ((path === '/admin' || path.startsWith('/admin/'))
    && path !== '/admin/login' && path !== adminSecurityPath) return adminSecurityPath;
  if ((path === '/mitglieder' || path.startsWith('/mitglieder/'))
    && !publicMemberPaths.some(prefix => path === prefix || path.startsWith(prefix + '/'))) return memberSecurityPath;
  return null;
}

export function accountSecurityDestination(input: unknown, securityPath: string, fallback: string) {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(input)) return fallback;
  try {
    const target = new URL(input, 'https://account.local');
    return target.origin === 'https://account.local' && securityRouteFor(target.pathname) === securityPath
      ? target.pathname + target.search + target.hash : fallback;
  } catch {
    return fallback;
  }
}

export function hasOAuthAuthentication(methods: readonly unknown[] | undefined) {
  return (methods ?? []).some(method => method === 'oauth'
    || (method !== null && typeof method === 'object' && 'method' in method && method.method === 'oauth'));
}
