import type { ReactNode } from 'react';
import { getAdminSectionUser } from '../../lib/admin-section-user';
import AdminSectionNav from './AdminSectionNav';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await getAdminSectionUser();
  return <>{admin && <AdminSectionNav />}{children}</>;
}
