import type { Metadata } from 'next';
import PasswordLogin from '../../../components/PasswordLogin';

export const metadata: Metadata = { title: 'Mitgliederanmeldung | RUNA NATURA', robots: { index: false, follow: false } };

export default function MemberLogin() {
  return <PasswordLogin title="Mitgliederbereich" destination="/mitglieder" />;
}
