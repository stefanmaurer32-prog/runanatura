'use server';

import { redirect } from 'next/navigation';
import { getGoogleMemberAuthOrigin } from '../../../../lib/runa-google-signin';
import { getMemberAuthOrigin, getRegistrationDocuments, readMemberEmail } from '../../../../lib/runa-registration';
import { saveRegistrationConsent } from '../../../../lib/registration-consent';
import { createClient } from '../../../../lib/supabase/server';

export async function completeGoogleRegistration(form: FormData) {
  const registrationPath = '/mitglieder/registrieren/google';
  if (!getGoogleMemberAuthOrigin() || !getMemberAuthOrigin()) redirect('/mitglieder/anmelden?status=google-zugang');

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user?.email_confirmed_at || !user.email || !user.identities?.some(identity => identity.provider === 'google')) {
    redirect('/mitglieder/anmelden?status=google');
  }
  const email = readMemberEmail(user.email);
  if (!email) redirect('/mitglieder/anmelden?status=google');

  const role = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  if (role.data?.role === 'member') redirect('/mitglieder');
  if (role.error || role.data) redirect('/mitglieder/anmelden?status=google-zugang');

  const docs = await getRegistrationDocuments();
  if (form.get('terms') !== 'on' || form.get('privacy') !== 'on' || !docs
    || docs.terms.document_id !== form.get('terms_document_id') || docs.privacy.document_id !== form.get('privacy_document_id')) {
    redirect(registrationPath + '?status=dokumente');
  }
  if (!await saveRegistrationConsent(user.id, email, docs)) redirect(registrationPath + '?status=fehler');

  const { data, error } = await supabase.rpc('activate_runa_registration');
  const activated = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  if ((error || !data) && activated.data?.role !== 'member') redirect(registrationPath + '?status=fehler');
  if (activated.data?.role !== 'member') redirect('/mitglieder/anmelden?status=google-zugang');
  redirect('/mitglieder?status=willkommen');
}
