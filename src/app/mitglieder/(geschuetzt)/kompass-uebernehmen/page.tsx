import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRunaMember } from '../../../../lib/runa-member';
import { compassHref } from '../../../../lib/runa-compass';
import { primaryCompass } from '../../../../lib/compass-definition';
import { compassTransferLogin, currentTransferSummary, readCompassTransfer } from '../../../../lib/compass-transfer';
import { discardCompassResult } from '../../../natur-kompass/transfer-actions';
import { acceptCompassTransfer } from './actions';
import styles from '../../members.module.css';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Kompass-Auswertung übernehmen | RUNA NATURA',robots:{index:false,follow:false},referrer:'no-referrer'};

export default async function CompassTransfer({searchParams}:{
  searchParams:Promise<{meldung?:string|string[]}>
}) {
  const member=await getRunaMember();
  if(!member) redirect(compassTransferLogin);
  const [{meldung},pending]=await Promise.all([searchParams,readCompassTransfer()]);
  let failed=false;
  const summary=pending?await currentTransferSummary(pending).catch(()=>{failed=true;return null;}):null;
  const restart=compassHref(pending?.slug??primaryCompass);
  return <section className={styles.members}>
    <Link href="/mitglieder/kompass-ergebnisse">Meine Kompass-Auswertungen</Link>
    <h1>Kompass-Auswertung übernehmen</h1>
    <section className={styles.profile}>
      {!pending ? <p>{meldung==='verwendet'?'Diese Vormerkung wurde bereits verwendet.':
        'In diesem Browser liegt keine gültige Vormerkung vor. Falls du die Auswertung in einem anderen Browser vorgemerkt hast, öffne Runa Natura dort erneut.'}</p>
        : failed ? <p role="alert">Die vorgemerkte Auswertung konnte gerade nicht geladen werden. Lade die Seite erneut.</p>
        : !summary ? <p role="status">Die vorgemerkte Auswertung gehört zu einer früheren Kompass-Fassung. Für eine neue Auswertung kannst du den Kompass erneut öffnen.</p>
        : <>
          {meldung==='fehler'&&<p className={styles.notice} role="alert">Die Auswertung konnte nicht übernommen werden. Versuche es erneut.</p>}
          <h2>{summary.title}</h2>
          <p>Prüfe deine vorgemerkte Auswertung, bevor du sie in deinem Konto speicherst.</p>
          {summary.themes.length>0&&<div className={styles.compassResults}>{summary.themes.map((theme,index)=>
            <article key={index}><h3>{theme.title}</h3>
              <progress aria-label={theme.title} value={theme.score} max={Math.max(1,...summary.themes.map(row=>row.score))}/>
            </article>
          )}</div>}
          {summary.goals.length>0&&<p>Deine gewählten Ziele · {summary.goals.join(', ')}</p>}
          <form action={acceptCompassTransfer}>
            <button type="submit" className={styles.primary}>Auswertung in mein Konto übernehmen</button>
          </form>
        </>}
      <div className={styles.materialActions}>
        <Link href={restart}>Kompass erneut öffnen</Link>
        {pending&&<form action={discardCompassResult}>
          <button type="submit" className={styles.secondary}>Vormerkung entfernen</button>
        </form>}
      </div>
    </section>
  </section>;
}
