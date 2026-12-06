import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import ContentEditor from '../../webseiten/[id]/ContentEditor';

export const metadata: Metadata = { title: 'FAQ | RUNA NATURA', robots: { index: false, follow: false } };

export default async function FaqEditorPage() {
  const { supabase } = await requireAdminSectionUser();
  const { data, error } = await supabase.from('cms_pages').select('id').eq('slug', 'faq').maybeSingle();
  if (error) return <section><p role="alert">Die FAQ-Seite konnte nicht geladen werden.</p>
    <Link href="/admin/webseitenverwaltung">Zurück zur Webseitenverwaltung</Link></section>;
  if (!data) redirect('/admin/webseitenverwaltung/faq/einstellungen');
  return <ContentEditor pageId={data.id} />;
}
