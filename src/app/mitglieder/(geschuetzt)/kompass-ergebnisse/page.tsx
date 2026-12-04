import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import { compassPlanSuggestions, readCompassSummary } from '../../../../lib/compass-summary';
import { developmentPlanPath } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import { removeCompassResult } from './actions';
import { importDevelopmentGoal } from '../entwicklungsplan/actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Meine Kompass-Auswertungen | RUNA NATURA',robots:{index:false,follow:false}};
const date=new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeZone:'Europe/Zurich'});

export default async function SavedCompassResults({searchParams}: {searchParams:Promise<{meldung?:string|string[]}>}) {
  const {supabase,user}=await requireRunaMember();
  const [{meldung},{data,error}]=await Promise.all([
    searchParams,supabase.from('runa_compass_results').select('id,created_at,summary')
      .eq('user_id',user.id).order('created_at',{ascending:false}).limit(40)
  ]);
  const message=meldung==='uebernommen'?'Deine vorgemerkte Auswertung wurde übernommen.'
    :meldung==='verworfen'?'Deine Vormerkung wurde entfernt.'
    :meldung==='gespeichert'?'Deine Auswertung wurde gespeichert.'
    :meldung==='entfernt'?'Die Auswertung wurde entfernt.'
    :meldung==='konflikt'?'Der Kompass wurde geändert. Starte eine neue Auswertung.'
    :meldung==='fehler'?'Die Auswertung konnte nicht aktualisiert werden.'
    :meldung==='ziel-ungueltig'?'Wähle ein Ziel oder einen Schwerpunkt aus deiner Auswertung.'
    :meldung==='ziel-fehler'?'Das Ziel konnte nicht übernommen werden.':null;

  return <section className={styles.members}>
    <Link href="/mitglieder">Zum Mitgliederbereich</Link>
    <h1>Meine Kompass-Auswertungen</h1>
    <div className={styles.materialActions}>
      <Link href="/mitglieder/natur-kompass">Kompass erneut durchführen</Link>
      <Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
    </div>
    {message&&<p className={styles.notice} role="status">{message}</p>}
    {error ? <p role="alert">Die Auswertungen konnten nicht geladen werden.</p>
      : !data.length ? <p>Du hast noch keine Auswertung gespeichert.</p>
      : <ul className={styles.materialCards}>{data.map(row=>{
        const result=readCompassSummary(row.summary);
        if (!result) return null;
        const top=Math.max(1,...result.themes.map(t=>t.score));
        const suggestions=compassPlanSuggestions(result);
        return <li className={styles.card} key={row.id}>
          <h2>{result.title}</h2>
          <p>{date.format(new Date(row.created_at))}</p>
          {result.themes.map(t=><p key={t.title}>{t.title}<br /><progress value={t.score} max={top} aria-label={t.title}/></p>)}
          {result.goals.length>0&&<p>Persönliche Ziele · {result.goals.join(', ')}</p>}
          {suggestions.length>0&&<details className={styles.savedPreview}><summary>Ziel in den Entwicklungsplan übernehmen</summary>
            <form action={importDevelopmentGoal.bind(null,row.id)} className={styles.developmentImport}>
              <label>Ziel oder Schwerpunkt
                <select name="suggestion" defaultValue="" required aria-label="Ziel oder Schwerpunkt">
                  <option value="" disabled>Bitte auswählen</option>
                  {suggestions.map(group=><optgroup key={group.label} label={group.label}>
                    {group.titles.map(title=><option key={title} value={title}>{title}</option>)}
                  </optgroup>)}
                </select>
              </label>
              <button type="submit" className={styles.secondary}>Ziel übernehmen</button>
            </form>
          </details>}
          <details className={styles.savedPreview}><summary>Auswertung entfernen</summary>
            <form action={removeCompassResult.bind(null,row.id)}>
              <button type="submit" className={styles.secondary}>Auswertung endgültig entfernen</button>
            </form>
          </details>
        </li>;
      })}</ul>}
  </section>;
}
