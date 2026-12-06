import { MemberNavigation } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentPlanPath,formatDevelopmentDate } from '../../../../lib/runa-development-plan';
import {
  growthLabel,growthMetrics,growthPath,growthPeriod,growthPeriods,growthReviewDate,growthShiftDate,journalKinds,journalMoods,type GrowthMetric,type GrowthSnapshot,type JourneyEntry
} from '../../../../lib/runa-growth';
import { emptyJournalFilters, getJournalPage, journalDownloadPath, journalFilterParams, readJournalFilters, type JournalFilters } from '../../../../lib/runa-journal';
import { calendarDateKey } from '../../../../lib/zurich-calendar';
import styles from '../../members.module.css';
import GrowthSharing from '../../../../components/growth/GrowthSharing';
import { deleteJournal,saveJournal } from './actions';
import JournalEntrySharing from './JournalEntrySharing';
import JournalFiltersForm from './JournalFiltersForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'Meine Entwicklung | RUNA NATURA',robots:{index:false,follow:false}};
const messages=new Map([
  ['gespeichert','Dein Eintrag wurde gespeichert.'],['entfernt','Dein Eintrag wurde entfernt.'],
  ['eingaben','Prüfe Datum, Titel, Notiz und Stimmung.'],['fehler','Der Eintrag konnte gerade nicht gespeichert werden.']
]);
const metrics = Object.keys(growthMetrics) as GrowthMetric[];
const maximumEntries = 15;

function JournalForm({today,entry}: {today:string;entry?:JourneyEntry}) {
  return <form action={saveJournal.bind(null,entry?.id??'')}>
    <label>Art des Eintrags<select name="kind" defaultValue={entry?.kind??'reflection'}>
      {Object.entries(journalKinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Datum<input type="date" name="day" min="1900-01-01" max={today} defaultValue={entry?.recorded_on??today} required/></label>
    <label>Stimmung (freiwillig)<select name="mood" defaultValue={entry?.mood??''}>
      <option value="">Keine Stimmung angeben</option>
      {Object.entries(journalMoods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Titel<input name="title" maxLength={140} defaultValue={entry?.title} required/></label>
    <label>Notiz<textarea name="note" maxLength={2500} rows={4} defaultValue={entry?.note}/></label>
    <button className={styles.primary}>Eintrag speichern</button>
  </form>;
}

export default async function GrowthPage({searchParams}: {
  searchParams:Promise<{zeitraum?:string;datum?:string;meldung?:string;seite?:string} & Partial<Record<keyof JournalFilters, string|string[]>>>
}) {
  const [member,params]=await Promise.all([requireRunaMember(),searchParams]);
  const {supabase,user}=member;
  const period=growthPeriod(params.zeitraum);
  const today=calendarDateKey(new Date());
  const anchor=growthReviewDate(params.datum,today);
  const page=typeof params.seite==='string' && /^[1-9]\d{0,3}$/.test(params.seite) ? Number(params.seite) : 1;
  const offset=(page-1)*maximumEntries;
  const filters=readJournalFilters(params);
  const [overview,journal,profile]=await Promise.all([
    supabase.rpc('runa_growth_overview',{p_period:period,p_anchor:anchor}),
    filters ? getJournalPage(member,filters,offset,maximumEntries) : null,
    supabase.from('profiles').select('first_name').eq('id',user.id).maybeSingle()
  ]);
  const snapshot=overview.error ? null : overview.data as GrowthSnapshot|null;
  const firstName=typeof profile.data?.first_name==='string' ? profile.data.first_name.trim().slice(0,50) : '';
  const max = Math.max(1,...(snapshot?.series.map(point=>point.total)??[]));
  const message=typeof params.meldung==='string' ? messages.get(params.meldung) : null;
  const entries=(journal?.data??[]) as JourneyEntry[];
  const hasMore=(journal?.count??0)>offset+maximumEntries;
  const filterSearch=journalFilterParams(filters??emptyJournalFilters).toString();
  const periodHref=(key:string,day:string|null, keepFilters=true)=>growthPath+'?zeitraum='+key+(day ? '&datum='+day : '')
    +(keepFilters && filterSearch ? '&'+filterSearch : '');
  const journalPage=(number:number)=>periodHref(period,anchor)+'&seite='+number+'#tagebuch';
  const goalCount=snapshot?.totals.goal??0;
  return <section className={styles.members}>
    <MemberNavigation aria-label="Meine Entwicklung">
      <Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
      <Link href="/mitglieder/kompass-ergebnisse">Kompass-Ergebnisse vergleichen</Link>
    </MemberNavigation>
    <h1>Meine Entwicklung</h1>
    <GrowthSharing firstName={firstName} progress={goalCount ? goalCount+' erreichte Ziele' : undefined}/>
    {!snapshot ? <p role="alert">Deine Entwicklungsübersicht konnte gerade nicht geladen werden.</p> : <>
      <section aria-labelledby="growth-study" className={styles.view}>
        <h2 id="growth-study">Mein Entwicklungsverlauf</h2>
        <MemberNavigation aria-label="Zeitraum für den Rückblick">
          {Object.entries(growthPeriods).map(([value,label])=><Link key={value} href={periodHref(value,anchor)}
            aria-current={value===period?'page':undefined}>{label}</Link>)}
        </MemberNavigation>
        <p>Rückblick vom {formatDevelopmentDate(snapshot.from)} bis {formatDevelopmentDate(snapshot.to)}.</p>
        <MemberNavigation aria-label="Frühere und spätere Rückblicke">
          {snapshot.from>'1900-01-01' && <Link href={periodHref(period,growthShiftDate(snapshot.from,-1))}>Früherer Rückblick</Link>}
          {snapshot.to<today && <Link href={periodHref(period,growthShiftDate(snapshot.to,1))}>Späterer Rückblick</Link>}
        </MemberNavigation>
        <dl className={styles.growthStats}>{metrics.map(metric=><div className={styles.card} key={metric}>
          <dt>{growthMetrics[metric]}</dt>
          <dd>{metric==='active_days'||metric==='streak' ? (snapshot.totals[metric]??0)
            : <>{snapshot.period[metric]??0} im Zeitraum · {snapshot.totals[metric]??0} bisher</>}</dd>
        </div>)}</dl>
        {snapshot.series.length>0 && <ul className={styles.growthChart} aria-label="Einträge im Zeitverlauf">
          {snapshot.series.map(point=><li key={point.day}>
            <time dateTime={point.day}>{period==='year'
              ? new Intl.DateTimeFormat('de-CH',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(point.day+'T12:00:00Z'))
              : formatDevelopmentDate(point.day)}</time>
            <progress max={max} value={point.total} aria-label={point.total+' Einträge'}/>
            <span>{point.total}</span>
          </li>)}
        </ul>}
        {snapshot.timeline.length ? <details className={styles.savedPreview}>
          <summary>Einträge im gewählten Zeitraum</summary>
          <ul className={styles.materialList}>{snapshot.timeline.map((item,index)=><li key={item.kind+item.day+index}>
            <div><strong>{item.title}</strong><br/><time dateTime={item.day}>{formatDevelopmentDate(item.day)}</time> · {growthLabel(item.kind)}</div>
          </li>)}</ul>
        </details> : <p>Für diesen Zeitraum gibt es noch keine Einträge.</p>}
      </section>
      <section aria-labelledby="growth-awards" className={styles.view}>
        <h2 id="growth-awards">Meine Auszeichnungen</h2>
        {!snapshot.awards.length ? <p>Deine Auszeichnungen erscheinen hier, sobald du die passenden Meilensteine erreichst.</p>
          : <ul className={`${styles.materialCards} ${styles.growthShareCards}`}>{snapshot.awards.map(award=><li key={award.id} className={styles.card}>
            <h3>{award.symbol} {award.title}</h3>
            <p>{award.message}</p>
            <time dateTime={award.day}>{formatDevelopmentDate(award.day)}</time>
            <GrowthSharing award={award} firstName={firstName}/>
          </li>)}</ul>}
      </section>
    </>}
    <section id="tagebuch" className={styles.profile} aria-labelledby="growth-journal">
      <h2 id="growth-journal">Mein Entwicklungstagebuch</h2>
      <p>Hier kannst du persönliche Gedanken, Meilensteine und weitere Aktivitäten für dich festhalten.</p>
      {message&&<p role="status" className={styles.notice}>{message}</p>}
      <details className={styles.savedPreview}><summary>Eintrag hinzufügen</summary><JournalForm today={today}/></details>
      <JournalFiltersForm values={filters??emptyJournalFilters} period={period} anchor={anchor} today={today}
        reset={!filters||filterSearch ? periodHref(period,anchor,false)+'#tagebuch' : undefined}/>
      {filters && <p><a href={journalDownloadPath+(filterSearch?'?'+filterSearch:'')}>
        {filterSearch ? 'Gefilterte Einträge als Text exportieren' : 'Tagebuch als Text exportieren'}
      </a></p>}
      {!filters ? <p role="alert">Prüfe den Suchtext und den gewählten Zeitraum.</p>
        : journal?.error && journal.error.code!=='PGRST103' ? <p role="alert">Dein Tagebuch konnte nicht geladen werden.</p>
        : entries.length ? <ul className={styles.materialList}>{entries.map(entry=><li key={entry.id}><div>
          <h3>{entry.title}</h3>
          <p>{journalKinds[entry.kind]} · <time dateTime={entry.recorded_on}>{formatDevelopmentDate(entry.recorded_on)}</time>
            {entry.mood && ` · ${journalMoods[entry.mood]}`}</p>
          {entry.note&&<p className={styles.materialText}>{entry.note}</p>}
          <details className={styles.savedPreview}><summary>Eintrag bearbeiten</summary><JournalForm entry={entry} today={today}/></details>
          <JournalEntrySharing key={JSON.stringify([entry.title,entry.note])} title={entry.title} note={entry.note}/>
          <details className={styles.savedPreview}><summary>Eintrag entfernen</summary>
            <form action={deleteJournal.bind(null,entry.id)}><button className={styles.secondary}>Eintrag endgültig entfernen</button></form>
          </details>
        </div></li>)}</ul> : <p>{filterSearch ? 'Für die gewählten Filter gibt es auf dieser Seite keine Einträge.' : 'Auf dieser Seite gibt es keine Tagebucheinträge.'}</p>}
      {filters&&(page>1||hasMore)&&<MemberNavigation aria-label="Tagebuchseiten">
        {page>1&&<Link href={journalPage(page-1)}>Vorherige Seite</Link>}
        {hasMore&&<Link href={journalPage(page+1)}>Nächste Seite</Link>}
      </MemberNavigation>}
    </section>
  </section>;
}
