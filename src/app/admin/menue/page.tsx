import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { readPublicCmsRedirects } from '../../../lib/cms-redirects';
import { readMenuConfiguration } from '../../../lib/site-navigation';
import { compassHref } from '../../../lib/runa-compass';
import MenuAdmin from './MenuAdmin';
import styles from '../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Menüverwaltung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MenuPage() {
  const { supabase } = await requireAdminSectionUser();
  const [menu, pages, pakete, compasses, pageDrafts, redirects] = await Promise.all([
    supabase.from('cms_menu_configuration').select('draft,published,previous,revision,version').eq('id',true).maybeSingle(),
    supabase.from('cms_published_pages').select('slug,snapshot').order('slug'),
    supabase.from('runa_membership_packages').select('id,name').order('name'),
    supabase.from('runa_compass_publications').select('slug,title:definition->>title').eq('visible',true).order('slug'),
    supabase.from('cms_pages').select('id,slug').order('slug'),
    readPublicCmsRedirects()
  ]);
  const configuration = readMenuConfiguration(menu.data);
  const links = [
    ...(pages.data ?? []).map(page => ({
      label: typeof page.snapshot?.title === 'string' ? page.snapshot.title : page.slug,
      url: page.slug === '/' ? '/' : '/' + page.slug
    })),
    ...(compasses.data ?? []).map(compass => ({ label: compass.title ?? compass.slug, url: compassHref(compass.slug) }))
  ];
  return (
    <section className={styles.members}>
      <Link href="/admin/webseitenverwaltung">Webseitenverwaltung</Link>
      <h1>Menüverwaltung</h1>
      {configuration ? <MenuAdmin initial={configuration} pages={links} packages={pakete.data ?? []}
        pageDrafts={pageDrafts.data ?? []} redirects={redirects ?? []}
        checkAvailable={!pages.error && !pageDrafts.error && redirects !== null}/> :
        <p role="alert">Die Menüverwaltung konnte nicht geladen werden.</p>}
    </section>
  );
}
