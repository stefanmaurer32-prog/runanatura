import { createServerClient } from '@supabase/ssr';
import type { CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasOAuthAuthentication, securityRouteFor, verifiedAuthenticatorFactors } from './lib/account-mfa';
import { readPublicCmsRedirect } from './lib/cms-redirects';

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

export async function middleware(request: NextRequest) {
  const slug = /^\/([a-z0-9-]+)\/?$/.exec(request.nextUrl.pathname)?.[1];
  if (slug && slug !== 'admin' && slug !== 'mitglieder' && slug !== 'natur-kompass') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next();
    const destination = await readPublicCmsRedirect(slug);
    if (!destination) return NextResponse.next();
    const target = request.nextUrl.clone();
    target.pathname = `/${destination.target}`;
    return NextResponse.redirect(target, destination.permanent ? 308 : 307);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },

        setAll(cookiesToSet: CookieToSet[]) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          response = NextResponse.next({ request });

          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  const securityRoute = securityRouteFor(pathname);
  const isAdminPath = (pathname === '/admin' || pathname.startsWith('/admin/')) && pathname !== '/admin/login';
  const needsFactor = securityRoute && user && verifiedAuthenticatorFactors(user).length > 0;
  if (user && (isAdminPath || needsFactor)) {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (isAdminPath && hasOAuthAuthentication(data?.currentAuthenticationMethods)) {
      const target = request.nextUrl.clone();
      target.pathname = '/admin/login';
      target.search = '?status=passwort';
      const login = NextResponse.redirect(target, 303);
      for (const cookie of response.cookies.getAll()) login.cookies.set(cookie);
      return login;
    }
    if (needsFactor && data?.currentLevel !== 'aal2') {
      const target = request.nextUrl.clone();
      target.pathname = securityRoute;
      target.search = '';
      target.searchParams.set('weiter', pathname + request.nextUrl.search);
      const challenge = NextResponse.redirect(target, 303);
      for (const cookie of response.cookies.getAll()) challenge.cookies.set(cookie);
      return challenge;
    }
  }

  return response;
}

export const config = {
  // The audio upload handler authenticates directly and bounds the upload stream itself.
  matcher: ['/admin', '/admin/((?!audio/hochladen(?:/|$)).*)', '/mitglieder/:path*', '/natur-kompass/:path*', '/:cmsSlug([a-z0-9-]+)'],
};
