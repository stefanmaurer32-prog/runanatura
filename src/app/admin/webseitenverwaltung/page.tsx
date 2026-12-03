import type { Metadata } from 'next';
import AdminSectionOverview from '../AdminSectionOverview';
import { websiteAdmin } from '../admin-sections';

export const metadata: Metadata = { title: 'Webseitenverwaltung | RUNA NATURA', robots: { index: false, follow: false } };

export default function WebsiteAdminPage() {
  return <AdminSectionOverview group={websiteAdmin} />;
}
