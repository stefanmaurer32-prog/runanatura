import type { Metadata } from 'next';
import AdminSectionOverview from '../AdminSectionOverview';
import { offerAdmin } from '../admin-sections';

export const metadata: Metadata = { title: 'Angebote & Buchungen | RUNA NATURA', robots: { index: false, follow: false } };

export default function OfferAdminPage() {
  return <AdminSectionOverview group={offerAdmin} />;
}
