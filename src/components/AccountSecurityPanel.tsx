import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRunaMember } from '../lib/runa-member';
import { accountSecurityDestination, adminSecurityPath, memberSecurityPath, verifiedAuthenticatorFactors } from '../lib/account-mfa';
import AccountFactorSetup from './AccountFactorSetup';
import AccountFactorChallenge from './AccountFactorChallenge';
import AccountFactorRemoval from './AccountFactorRemoval';

export default async function AccountSecurityPanel({ admin, next }: { admin: boolean; next?: string }) {
  const member = await getRunaMember();
  if (!member) redirect(admin ? '/admin/login' : '/mitglieder/anmelden');
  if (admin && member.role === 'member') redirect('/mitglieder/konto');

  const privacyPath = '/admin/kunden/datenschutz';
  const securityPath = admin ? adminSecurityPath : memberSecurityPath;
  const fallback = admin ? '/admin' : '/mitglieder/konto';
  const destination = accountSecurityDestination(next, securityPath, fallback);
  const factors = verifiedAuthenticatorFactors(member.user).map((factor, index) => ({
    id: factor.id, label: factor.friendly_name || `Authenticator-App ${index + 1}`,
  }));
  const { data, error } = await member.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const privacyReady = !error && data?.currentLevel === 'aal2';

  return <>
    <h1>Kontosicherheit</h1>
    {error || !data?.currentLevel ? <p role="alert">Der Anmeldestatus konnte nicht geprüft werden. Melde dich erneut an.</p>
      : factors.length && data.currentLevel !== 'aal2' ? <>
        <p>Bestätige deine Anmeldung mit dem sechsstelligen Code aus deiner Authenticator-App.</p>
        <AccountFactorChallenge factors={factors} destination={destination} />
        <p><Link href={admin ? '/admin/login' : '/mitglieder/anmelden'}>Mit einem anderen Konto anmelden</Link></p>
      </> : <>
        <p>{admin ? 'Für die Datenschutzverwaltung ist eine Zwei-Faktor-Anmeldung erforderlich.'
          : 'Wir empfehlen die Zwei-Faktor-Anmeldung für dein Kundenkonto. Die Einrichtung ist freiwillig.'}</p>
        {factors.length ? <>
          <p>Zwei-Faktor-Anmeldung ist aktiv.</p>
          {!admin && member.role === 'member' && <ul>{factors.map(factor => <li key={factor.id}>
            {factor.label}<AccountFactorRemoval factorId={factor.id} />
          </li>)}</ul>}
        </> : <AccountFactorSetup />}
        <p><Link href={destination}>{admin ? 'Zurück zur Administration' : 'Zurück zu Mein Konto'}</Link></p>
      </>}
    {admin && !error && data?.currentLevel && <p>
      <Link href={privacyPath}>Datenschutz &amp; Auskunftsbegehren öffnen</Link>
      {!privacyReady && ' · Zwei-Faktor-Anmeldung erforderlich'}
    </p>}
  </>;
}
