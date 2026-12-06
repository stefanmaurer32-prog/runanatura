import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { canRedirectCmsSource, readCmsRedirectSlug } from '../../../../lib/cms-redirects';
import styles from '../../admin-sections.module.css';
import seoStyles from '../seo.module.css';
import { saveCmsRedirect } from './actions';

export const metadata: Metadata = { title: 'Weiterleitungen | RUNA NATURA', robots: { index: false, follow: false } };

const messages = new Map([
  ['gespeichert', 'Die Weiterleitung wurde gespeichert.'],
  ['ungueltig', 'Prüfe die Adressen. Systemseiten können nicht umgeleitet werden.'],
  ['seiten', 'Das Ziel muss veröffentlicht sein und die alte Adresse darf keine veröffentlichte Seite haben.'],
  ['doppelt', 'Für diese alte Adresse besteht bereits eine Regel.'],
  ['konflikt', 'Die Regel wurde inzwischen geändert. Lade die Seite erneut.'],
  ['fehler', 'Die Weiterleitung konnte nicht gespeichert werden.']
]);

type CmsRedirect = { source_slug: string; target_slug: string; permanent: boolean; active: boolean; revision: number };

function RedirectForm({ redirect, targets }: { redirect?: CmsRedirect; targets: string[] }) {
  const oldTarget = redirect?.target_slug;
  return <form className={seoStyles.keywordSearch} action={saveCmsRedirect.bind(null, redirect?.source_slug ?? null, redirect?.revision ?? null)}>
    {!redirect && <label>Alter CMS-Pfad<input name="source" placeholder="/alter-pfad" required maxLength={101} /></label>}
    <label>Zielseite<select name="target" required defaultValue={oldTarget ?? ''}>
      <option value="" disabled>Ziel wählen</option>
      {oldTarget && !targets.includes(oldTarget) && <option value={oldTarget}>/{oldTarget} · nicht veröffentlicht</option>}
      {targets.map(target => <option key={target} value={target}>/{target}</option>)}
    </select></label>
    <label>Weiterleitungsart<select name="mode" defaultValue={redirect?.permanent ? 'permanent' : 'temporary'}>
      <option value="temporary">Vorübergehend (307)</option>
      <option value="permanent">Dauerhaft (308)</option>
    </select></label>
    <label><span>Aktiv</span><input name="active" type="checkbox" defaultChecked={redirect?.active ?? false} /></label>
    <button type="submit">Regel speichern</button>
  </form>;
}

export default async function RedirectsPage({ searchParams }: {
  searchParams: Promise<{ meldung?: string | string[] }>;
}) {
  const { supabase } = await requireAdminSectionUser();
  const [{ meldung }, redirects, publications] = await Promise.all([
    searchParams,
    supabase.from('runa_cms_redirects').select('source_slug,target_slug,permanent,active,revision').order('source_slug'),
    supabase.from('cms_published_pages').select('slug').order('slug')
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;
  const published = new Set((publications.data ?? []).map(page => page.slug));
  const targets = [...published].filter(slug => readCmsRedirectSlug(slug) === slug);
  return <section className={styles.page}>
    <Link href="/admin/seo">Zur SEO-Übersicht</Link>
    <h1>CMS-Weiterleitungen</h1>
    <p>Leite eine alte CMS-Adresse auf eine veröffentlichte Seite um.</p>
    {process.env.RUNA_SEO_REDIRECTS_ENABLED !== 'true' && <p role="status">Die Auslieferung der Regeln ist in dieser Umgebung deaktiviert.</p>}
    {message && <p role="status">{message}</p>}
    {redirects.error || publications.error ? <p role="alert">Die Regeln oder veröffentlichten Seiten konnten nicht geladen werden.</p> : <>
      <section className={styles.card}>
        <h2>Neue Weiterleitung</h2>
        <RedirectForm targets={targets} />
      </section>
      <div className={seoStyles.pages}>
        {redirects.data.map(item => <section className={styles.card} key={item.source_slug}>
          <h2>/{item.source_slug} → /{item.target_slug}</h2>
          <p>{!item.active ? 'Inaktiv' : (published.has(item.source_slug) || !published.has(item.target_slug)
            || !canRedirectCmsSource(item.source_slug)) ? 'Ausgesetzt, weil Quelle oder Ziel geändert wurde' : 'Aktiv'}</p>
          <RedirectForm redirect={item} targets={targets} />
        </section>)}
      </div>
    </>}
  </section>;
}
