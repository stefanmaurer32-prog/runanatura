import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getRunaMember } from '../../../../lib/runa-member';
import { getMemberAuthOrigin, recoveryCookie } from '../../../../lib/runa-registration';
import { createClient } from '../../../../lib/supabase/server';
import { compassTransferPath, readCompassTransfer } from '../../../../lib/compass-transfer';

export async function GET(request: Request) {
  const origin = getMemberAuthOrigin();
  if (!origin) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const query = new URL(request.url).searchParams;
  const code = query.get('code');
  const flowId = query.get('sb_flow_id');
  const next = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
  });
  if (!code || code.length > 512) return next('/mitglieder/anmelden?status=link');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session || !data.user) return next('/mitglieder/anmelden?status=link');

  if ('redirectType' in data && data.redirectType === 'recovery') {
    const jar = await cookies();
    jar.set(recoveryCookie, data.user.id, {
      httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', maxAge: 600,
      path: '/mitglieder/passwort-setzen'
    });
    return next('/mitglieder/passwort-setzen');
  }

  const member = await getRunaMember();
  if (member) return next(await readCompassTransfer()?compassTransferPath:'/mitglieder?status=willkommen');
  return next('/mitglieder/anmelden?status=zugang');
}
