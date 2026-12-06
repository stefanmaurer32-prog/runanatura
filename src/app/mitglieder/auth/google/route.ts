import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../../../lib/runa-registration';
import { getGoogleMemberAuthOrigin } from '../../../../lib/runa-google-signin';

export async function GET(request: NextRequest) {
  const origin = getGoogleMemberAuthOrigin();
  if (!origin) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const next = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  const code = request.nextUrl.searchParams.get('code');
  if (!code || code.length > 512) return next('/mitglieder/anmelden?status=google');

  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(changes: { name: string; value: string; options: CookieOptions }[]) {
          for (const { name, value, options } of changes) {
            request.cookies.set(name, value);
            pending.set(name, { value, options });
          }
        },
      },
    },
  );
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user || !data.session) return next('/mitglieder/anmelden?status=google');

  const role = await supabase.from('user_roles').select('role').eq('user_id', data.user.id).maybeSingle();
  if (!data.user.identities?.some(identity => identity.provider === 'google')
    || !data.user.email_confirmed_at || role.error || (role.data && role.data.role !== 'member')) {
    return next('/mitglieder/anmelden?status=google-zugang');
  }

  if (!role.data && (!getMemberAuthOrigin() || !await getRegistrationDocuments())) {
    return next('/mitglieder/anmelden?status=google-zugang');
  }
  const response = next(role.data ? '/mitglieder' : '/mitglieder/registrieren/google');
  for (const [name, { value, options }] of pending) response.cookies.set(name, value, options);
  return response;
}
