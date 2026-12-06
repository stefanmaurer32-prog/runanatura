import { redirect } from 'next/navigation';
import { getAdminSectionUser } from '../../../../lib/admin-section-user';
import ContentEditor from './ContentEditor';

export default async function WebsiteEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await getAdminSectionUser();
  if (admin && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    const { data } = await admin.supabase.from('cms_pages').select('id').eq('id', id).eq('slug', 'faq').maybeSingle();
    if (data) redirect('/admin/webseitenverwaltung/faq');
  }
  return <ContentEditor pageId={id} />;
}
