import type { Metadata } from 'next';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import WebsitePages from '../../../webseiten/WebsitePages';

export const metadata: Metadata = { title: 'FAQ-Seiteneinstellungen | RUNA NATURA', robots: { index: false, follow: false } };

export default async function FaqAdminPage() {
  await requireAdminSectionUser();
  return <WebsitePages faqOnly />;
}
