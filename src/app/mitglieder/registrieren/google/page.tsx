import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getGoogleMemberAuthOrigin } from '../../../../lib/runa-google-signin';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../../../lib/runa-registration';
import { createClient } from '../../../../lib/supabase/server';
import styles from '../../members.module.css';
import { completeGoogleRegistration } from './actions';

export const metadata: Metadata = { title: 'Google-Registrierung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function GoogleRegistrationPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!getGoogleMemberAuthOrigin() || !getMemberAuthOrigin()) redirect('/mitglieder/anmelden?status=google-zugang');
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user?.email_confirmed_at || !user.email || !user.identities?.some(identity => identity.provider === 'google')) {
    redirect('/mitglieder/anmelden?status=google');
  }
  const role = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  if (role.data?.role === 'member') redirect('/mitglieder');
  if (role.error || role.data) redirect('/mitglieder/anmelden?status=google-zugang');

  const [docs, { status }] = await Promise.all([getRegistrationDocuments(), searchParams]);
  return <section className={styles.members}>
    <Link href="/mitglieder/anmelden">Zur Anmeldung</Link>
    <section className={styles.profile}>
      <h1>Google-Registrierung abschliessen</h1>
      <p>Konto-E-Mail <strong>{user.email}</strong></p>
      {status === 'dokumente' && <p role="alert">Bitte bestätige die aktuellen AGB und die Datenschutzerklärung.</p>}
      {status === 'fehler' && <p role="alert">Dein Kundenkonto konnte gerade nicht freigeschaltet werden. Versuche es erneut.</p>}
      {docs ? <form action={completeGoogleRegistration}>
        <input type="hidden" name="terms_document_id" value={docs.terms.document_id} />
        <input type="hidden" name="privacy_document_id" value={docs.privacy.document_id} />
        <label><input type="checkbox" name="terms" required /> Ich akzeptiere die <Link href={docs.terms.version_url}>AGB</Link>.</label>
        <label><input type="checkbox" name="privacy" required /> Ich habe die <Link href={docs.privacy.version_url}>Datenschutzerklärung</Link> gelesen.</label>
        <button className={styles.primary}>Kundenkonto freischalten</button>
      </form> : <p>Die Registrierung ist gerade nicht verfügbar.</p>}
    </section>
  </section>;
}
