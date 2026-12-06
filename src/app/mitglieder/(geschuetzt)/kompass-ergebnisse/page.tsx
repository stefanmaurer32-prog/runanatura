import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import { compassPlanSuggestions, readCompassSummary } from '../../../../lib/compass-summary';
import { primaryCompass } from '../../../../lib/compass-definition';
import { compassPublicationTable } from '../../../../lib/runa-compass';
import { calendarDateKey } from '../../../../lib/zurich-calendar';
import GrowthSharing from '../../../../components/growth/GrowthSharing';
import { developmentPlanPath } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import { removeCompassResult } from './actions';
import { CompassComparison, type SavedCompassResult } from './CompassComparison';
import { importDevelopmentGoal } from '../entwicklungsplan/actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Meine Kompass-Auswertungen | RUNA NATURA',robots:{index:false,follow:false},referrer:'no-referrer'};
const date=new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeZone:'Europe/Zurich'});

export default async function SavedCompassResults({searchParams}: {
  searchParams:Promise<{meldung?:string|string[];erste?:string|string[];zweite?:string|string[]}>;
}) {
  const {supabase,user}=await requireRunaMember();
  const [{meldung,erste,zweite},{data,error},profile]=await Promise.all([
    searchParams,supabase.from('runa_compass_results').select('id,slug,source_revision,created_at,summary')
      .eq('user_id',user.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(40),
    supabase.from('profiles').select('first_name').eq('id',user.id).maybeSingle()
  ]);
  const results:SavedCompassResult[]=(data??[]).flatMap(row=>{
    const result=readCompassSummary(row.summary);
    return result?[{ id:row.id,slug:row.slug,revision:row.source_revision,createdAt:row.created_at,summary:result }]:[];
  });
  const slugs=[...new Set([primaryCompass,...results.map(result=>result.slug)])];
  const publicCompasses = results.length
    ? await supabase.from(compassPublicationTable).select('slug').eq('visible',true).eq('audience','public').in('slug',slugs)
    : null;
  const publicSlugs=new Set(publicCompasses?.data?.map(row=>row.slug));
  const defaultSlug=publicSlugs.has(primaryCompass) ? primaryCompass : null;
  const firstName=typeof profile.data?.first_name==='string' ? profile.data.first_name.trim().slice(0,50) : undefined;
  const message=meldung==='uebernommen'?'Deine vorgemerkte Auswertung wurde übernommen.'
    :meldung==='verworfen'?'Deine Vormerkung wurde entfernt.'
    :meldung==='gespeichert'?'Deine Auswertung wurde gespeichert.'
    :meldung==='entfernt'?'Die Auswertung wurde entfernt.'
    :meldung==='konflikt'?'Der Kompass wurde geändert. Starte eine neue Auswertung.'
    :meldung==='fehler'?'Die Auswertung konnte nicht aktualisiert werden.'
    :meldung==='ziel-ungueltig'?'Wähle ein Ziel oder einen Schwerpunkt aus deiner Auswertung.'
    :meldung==='ziel-fehler'?'Das Ziel konnte nicht übernommen werden.':null;

  return <section className={styles.members}>
    <Link href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</Link>
    <h1>Meine Kompass-Auswertungen</h1>
    <MemberNavigation aria-label="Kompass und Entwicklung">
      <Link href="/mitglieder/natur-kompass">Kompass erneut durchführen</Link>
      <Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
      <Link href="/mitglieder/entwicklung">Meine Entwicklung</Link>
    </MemberNavigation>
    {message&&<p className={styles.notice} role="status">{message}</p>}
    {error ? <p role="alert">Die Auswertungen konnten nicht geladen werden.</p>
      : <>
        <CompassComparison results={results} firstId={typeof erste==='string'?erste:undefined} secondId={typeof zweite==='string'?zweite:undefined}/>
        {!results.length ? <p>Du hast noch keine Auswertung gespeichert.</p>
        : <ul className={`${styles.materialCards} ${styles.growthShareCards}`}>{results.map(row=>{
        const result=row.summary;
        const top=Math.max(1,...result.themes.map(t=>t.score));
        const suggestions=compassPlanSuggestions(result);
        return <li className={styles.card} key={row.id}>
          <h2>{result.title}</h2>
          <p><time dateTime={row.createdAt}>{date.format(new Date(row.createdAt))}</time></p>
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
          <GrowthSharing context="compass" publicCompassSlug={publicSlugs.has(row.slug) ? row.slug : defaultSlug}
            firstName={firstName} day={calendarDateKey(row.createdAt)} highlight={result.themes[0]?.title}/>
          <details className={styles.savedPreview}><summary>Auswertung entfernen</summary>
            <form action={removeCompassResult.bind(null,row.id)}>
              <button type="submit" className={styles.secondary}>Auswertung endgültig entfernen</button>
            </form>
          </details>
        </li>;
      })}</ul>}
      </>}
  </section>;
}
