'use server';

import { redirect } from 'next/navigation';
import { googleMemberCallbackPath, getGoogleMemberAuthOrigin } from '../../../lib/runa-google-signin';
import { createClient } from '../../../lib/supabase/server';

export async function startGoogleMemberSignIn() {
  const origin = getGoogleMemberAuthOrigin();
  if (!origin) redirect('/mitglieder/anmelden?status=google');

  const supabase = await createClient();
  const redirectTo = new URL(googleMemberCallbackPath, origin).href;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) redirect('/mitglieder/anmelden?status=google');
  redirect(data.url);
}
