import { NextResponse } from 'next/server';
import { getGoogleMemberAuthOrigin } from '../../../../lib/runa-google-signin';
import { createClient } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  const origin = getGoogleMemberAuthOrigin();
  if (!origin) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const next = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  const query = new URL(request.url).searchParams;
  const code = query.get('code');
  if (!code || code.length > 512) return next('/mitglieder/anmelden?status=google');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user || !data.session) return next('/mitglieder/anmelden?status=google');

  const role = await supabase.from('user_roles').select('role').eq('user_id', data.user.id).maybeSingle();
  if (!data.user.identities?.some(identity => identity.provider === 'google')
    || role.error || role.data?.role !== 'member') {
    await supabase.auth.signOut({ scope: 'local' });
    return next('/mitglieder/anmelden?status=google-zugang');
  }
  return next('/mitglieder');
}
