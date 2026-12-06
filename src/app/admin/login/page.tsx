import PasswordLogin from '../../../components/PasswordLogin';

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <PasswordLogin title="Administration" destination="/admin"
    introduction={status === 'passwort' ? 'Melde dich für die Administration mit deinem Admin-Passwort an.' : undefined} />;
}
