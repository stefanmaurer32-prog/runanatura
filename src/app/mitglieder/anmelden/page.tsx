import type { Metadata } from 'next';
import PasswordLogin from '../../../components/PasswordLogin';

export const metadata: Metadata = { title: 'Mitgliederanmeldung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberLogin({
  searchParams
}: {
  searchParams: Promise<{ weiter?: string | string[] }>;
}) {
  const { weiter } = await searchParams;
  return <PasswordLogin title="Mitgliederbereich" destination={weiter === 'einladung' ? '/mitglieder/einladung' : '/mitglieder'} />;
}
