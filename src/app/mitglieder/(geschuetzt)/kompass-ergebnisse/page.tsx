import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import { removeCompassResult } from './actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Meine Kompass-Auswertungen | RUNA NATURA',robots:{index:false,follow:false}};
const date=new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeZone:'Europe/Zurich'});

function readSummary(value:unknown) {
  if (!value || typeof value!=='object') return null;
  const s=value as {title?:unknown;themes?:unknown;goals?:unknown};
  if(typeof s.title!=='string'||!Array.isArray(s.themes)||!Array.isArray(s.goals))return null;
  const themes=s.themes.flatMap(t=>t&&typeof t.title==='string'&&typeof t.score==='number'&&Number.isFinite(t.score)
    && t.score>0 ? [{title:t.title,score:t.score}] : []);
  return {title:s.title,themes,goals:s.goals.filter(g=>typeof g==='string') as string[]};
}

export default async function SavedCompassResults({searchParams}: {searchParams:Promise<{meldung?:string|string[]}>}) {
  const {supabase,user}=await requireRunaMember();
  const [{meldung},{data,error}]=await Promise.all([
    searchParams,supabase.from('runa_compass_results').select('id,created_at,summary')
      .eq('user_id',user.id).order('created_at',{ascending:false}).limit(40)
  ]);
  const message=meldung==='gespeichert'?'Deine Auswertung wurde gespeichert.'
    :meldung==='entfernt'?'Die Auswertung wurde entfernt.'
    :meldung==='konflikt'?'Der Kompass wurde geändert. Starte eine neue Auswertung.'
    :meldung==='fehler'?'Die Auswertung konnte nicht aktualisiert werden.':null;

  return <section className={styles.members}>
    <Link href="/mitglieder">Zum Mitgliederbereich</Link>
    <h1>Meine Kompass-Auswertungen</h1>
    <p><Link href="/mitglieder/natur-kompass">Kompass erneut durchführen</Link></p>
    {message&&<p className={styles.notice} role="status">{message}</p>}
    {error ? <p role="alert">Die Auswertungen konnten nicht geladen werden.</p>
      : !data.length ? <p>Du hast noch keine Auswertung gespeichert.</p>
      : <ul className={styles.materialCards}>{data.map(row=>{
        const result=readSummary(row.summary);
        if (!result) return null;
        const top=Math.max(1,...result.themes.map(t=>t.score));
        return <li className={styles.card} key={row.id}>
          <h2>{result.title}</h2>
          <p>{date.format(new Date(row.created_at))}</p>
          {result.themes.map(t=><p key={t.title}>{t.title}<br /><progress value={t.score} max={top} aria-label={t.title}/></p>)}
          {result.goals.length>0&&<p>Persönliche Ziele · {result.goals.join(', ')}</p>}
          <details className={styles.savedPreview}><summary>Auswertung entfernen</summary>
            <form action={removeCompassResult.bind(null,row.id)}>
              <button type="submit" className={styles.secondary}>Auswertung endgültig entfernen</button>
            </form>
          </details>
        </li>;
      })}</ul>}
  </section>;
}
