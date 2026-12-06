import { redirect } from 'next/navigation';
import { getAdminSectionUser } from '../../../../lib/admin-section-user';
import { compassHref, compassSlugValid } from '../../../../lib/compass-definition';
import { compassPublicationTable } from '../../../../lib/runa-compass';
import ContentEditor from './ContentEditor';

export default async function WebsiteEditorPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ kompass?: string | string[] }>;
}) {
  const [{ id }, { kompass }] = await Promise.all([params, searchParams]);
  const admin = await getAdminSectionUser();
  if (admin && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    const { data } = await admin.supabase.from('cms_pages').select('id').eq('id', id).eq('slug', 'faq').maybeSingle();
    if (data) redirect('/admin/webseitenverwaltung/faq');
  }
  const publications = admin && await admin.supabase.from(compassPublicationTable)
    .select('slug,title:definition->>title').eq('audience', 'public').eq('visible', true).order('slug');
  const compassOptions = publications
    ? publications.data?.flatMap(row => compassSlugValid(row.slug) && typeof row.title === 'string' && row.title.trim()
      ? [{ href: compassHref(row.slug), title: row.title }] : []) ?? null
    : undefined;
  return <ContentEditor pageId={id} compassOptions={compassOptions}
    preferredCompassHref={compassSlugValid(kompass) ? compassHref(kompass) : undefined} />;
}
