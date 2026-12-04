import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../lib/runa-audio';
import { compassDraftTable, compassPublicationTable } from '../../../lib/runa-compass';
import styles from '../../mitglieder/members.module.css';
import { createCompass } from './actions';

export const dynamic='force-dynamic';
export const metadata: Metadata={title:'Kompass verwalten | RUNA NATURA',robots:{index:false,follow:false}};

export default async function CompassAdmin({searchParams}:{searchParams:Promise<{meldung?:string|string[]}>}) {
  const {supabase}=await requireAudioAdmin();
  const [{meldung},drafts,published]=await Promise.all([
    searchParams,supabase.from(compassDraftTable).select('slug,title:definition->>title,revision').order('slug'),
    supabase.from(compassPublicationTable).select('slug,visible,source_revision')
  ]);
  const live=new Map(published.data?.map(row=>[row.slug,row]));
  return <section className={styles.members}>
    <Link href="/admin">Administration</Link>
    <h1>Runa Natur Kompass verwalten</h1>
    <Link href="/admin/natur-kompass/auszeichnungen">Auszeichnungen verwalten</Link>
    {meldung && <p className={styles.notice} role="alert">{meldung==='doppelt'?'Dieser Seitenpfad ist bereits vergeben.':'Der Entwurf konnte nicht angelegt werden. Prüfe deine Angaben.'}</p>}
    {drafts.error||published.error ? <p role="alert">Die Kompasse konnten nicht geladen werden.</p> : (
      <ul className={styles.materialList}>
        {drafts.data.map(d=>{
          const publication=live.get(d.slug);
          return <li key={d.slug}>
            <span>{d.title} · {publication?.visible
              ? publication.source_revision===d.revision?'Veröffentlicht':'Veröffentlicht · Neuer Entwurf'
              : publication?'Deaktiviert':'Entwurf'}</span>
            <Link href={`/admin/natur-kompass/${d.slug}`}>Bearbeiten</Link>
          </li>;
        })}
      </ul>
    )}
    <section className={styles.profile}>
      <h2>Neuen Kompass anlegen</h2>
      <form action={createCompass}>
        <label>Titel<input name="title" required maxLength={120}/></label>
        <label>Seitenpfad<input name="slug" required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="z-b-jahresreflexion"/></label>
        <label>Vorhandenen Kompass duplizieren (optional)<select name="from">
          <option value="">Leeren Entwurf beginnen</option>
          {drafts.data?.map(d=><option key={d.slug} value={d.slug}>{d.title}</option>)}
        </select></label>
        <button className={styles.primary} type="submit">Kompass als Entwurf erstellen</button>
      </form>
    </section>
  </section>;
}
