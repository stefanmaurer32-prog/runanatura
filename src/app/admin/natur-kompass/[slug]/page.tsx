import Link from 'next/link';
import { notFound } from 'next/navigation';
import { compassSlugValid, readCompass } from '../../../../lib/compass-definition';
import { requireAudioAdmin } from '../../../../lib/runa-audio';
import { compassDraftTable, compassEditorTargets, compassHref, compassPublicationTable, type CompassDraft } from '../../../../lib/runa-compass';
import styles from '../../../mitglieder/members.module.css';
import CompassEditor from '../CompassEditor';
import { publishCompass } from '../actions';

export const dynamic='force-dynamic';
const messages = new Map([
  ['gespeichert','Der Entwurf wurde gespeichert.'],
  ['veroeffentlicht','Diese Fassung wurde veröffentlicht.'],
  ['deaktiviert','Die Veröffentlichung wurde deaktiviert.'],
  ['konflikt','Der Entwurf wurde bereits geändert. Lade die aktuelle Fassung.'],
  ['ungueltig','Überprüfe die Felder sowie die Zuordnungen bei Fragen und Empfehlungen.'],
  ['unvollstaendig','Ergänze mindestens ein aktives Thema mit Auswertung sowie eine aktive Einstiegsfrage. Prüfe die Antworten und Bilder.'],
  ['fehler','Die Änderung konnte nicht gespeichert werden.']
]);

export default async function EditCompass({params,searchParams}: {
  params:Promise<{slug:string}>; searchParams:Promise<{meldung?:string|string[]}>;
}) {
  const admin=await requireAudioAdmin();
  const [{slug},{meldung}]=await Promise.all([params,searchParams]);
  if(!compassSlugValid(slug))notFound();
  const [draft,publication,packages,targets]=await Promise.all([
    admin.supabase.from(compassDraftTable).select('*').eq('slug',slug).maybeSingle(),
    admin.supabase.from(compassPublicationTable).select('visible,source_revision,audience').eq('slug',slug).maybeSingle(),
    admin.supabase.from('runa_membership_packages').select('id,name').order('name'),
    compassEditorTargets()
  ]);
  if (draft.error || publication.error || packages.error) return <p role="alert">Die Verwaltung konnte nicht geladen werden.</p>;
  const def=readCompass(draft.data?.definition);
  if (!draft.data || !def) notFound();
  const record={...draft.data,definition:def} as CompassDraft;
  const live=publication.data;
  const message=typeof meldung==='string'?messages.get(meldung):undefined;
  return <section className={styles.members}>
    <Link href="/admin/natur-kompass">Alle Kompasse</Link>
    <h1>{def.title}</h1>
    {message && <p className={styles.notice} role="status">{message}</p>}
    <section className={styles.profile}>
      <h2>Vorschau und Veröffentlichung</h2>
      {live?.visible && live.source_revision!==record.revision && <p>Ein neuer Entwurf ist gespeichert.</p>}
      <div className={styles.materialActions}>
        <Link href={`/admin/natur-kompass/${slug}/vorschau`}>Gespeicherten Entwurf testen</Link>
        {live?.visible && <Link href={compassHref(slug)}>Veröffentlichung ansehen</Link>}
        {live?.visible && live.audience === 'public' &&
          <>
            <Link href={{ pathname: '/admin/webseiten', query: { kompass: slug } }}>Auf einer Webseite platzieren</Link>
            <Link href={{ pathname: '/admin/e-mail/neu', query: { kompass: slug } }}>In neuer E-Mail-Vorlage verwenden</Link>
          </>}
      </div>
      <form action={publishCompass.bind(null,slug,record.revision)} className={styles.materialActions}>
        <button type="submit" name="operation" value="publish" className={styles.primary}>Gespeicherten Entwurf veröffentlichen</button>
        {live?.visible && <button type="submit" name="operation" value="hide" className={styles.secondary}>Veröffentlichung deaktivieren</button>}
      </form>
    </section>
    <section className={styles.profile}>
      <h2>Entwurf bearbeiten</h2>
      <CompassEditor key={record.revision} draft={record} packages={packages.data} targets={targets}/>
    </section>
  </section>;
}
