'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getMemberAuthOrigin, readMemberPassword, recoveryCookie } from '../../../lib/runa-registration';
import { createClient } from '../../../lib/supabase/server';

export async function setMemberPassword(form: FormData) {
  const origin = getMemberAuthOrigin();
  if (!origin) redirect('/mitglieder/anmelden');
  const supabase = await createClient();
  const jar = await cookies();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || jar.get(recoveryCookie)?.value !== user.id) redirect('/mitglieder/passwort-vergessen');

  const credentials = readMemberPassword(form);
  if (!credentials.password) redirect('/mitglieder/passwort-setzen?status=ungueltig');
  const { error } = await supabase.auth.updateUser({ password: credentials.password });
  if (error) redirect('/mitglieder/passwort-setzen?status=fehler');

  jar.set(recoveryCookie, '', {
    httpOnly: true, path: '/mitglieder/passwort-setzen', secure: origin.startsWith('https:'), maxAge: 0
  });
  await supabase.auth.signOut({ scope: 'global' });
  redirect('/mitglieder/anmelden?status=passwort');
}
