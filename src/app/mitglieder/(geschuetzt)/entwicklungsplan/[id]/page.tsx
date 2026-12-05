import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRunaMember } from '../../../../../lib/runa-member';
import { getCourseCatalogue, isMaterialSlug } from '../../../../../lib/runa-courses';
import { developmentCheckInTable, developmentGoalTable, developmentId, developmentPage, developmentPageSize,
  developmentPlanPath, formatDevelopmentDate, goalFields, checkInFields, type DevelopmentCheckIn, type DevelopmentGoal
} from '../../../../../lib/runa-development-plan';
import { calendarDateKey } from '../../../../../lib/zurich-calendar';
import styles from '../../../members.module.css';
import { editDevelopmentGoal, recordDevelopmentProgress, removeDevelopmentGoal, removeDevelopmentProgress } from '../actions';
import GoalFields from '../GoalFields';
import PlanPages from '../PlanPages';
import GrowthSharing from '../../../../../components/growth/GrowthSharing';
import GoalTasks from '../GoalTasks';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Mein Ziel | RUNA NATURA',robots:{index:false,follow:false}};

const messages=new Map([
  ['formular','Dieses Formular wurde bereits verwendet. Eröffne einen neuen Eintrag.'],
  ['angelegt','Dein Ziel wurde erfasst.'],
  ['uebernommen','Das Ziel aus deiner Kompass-Auswertung wurde übernommen.'],
  ['gespeichert','Dein Ziel wurde aktualisiert.'],
  ['konflikt','Das Ziel wurde zwischenzeitlich geändert. Prüfe die aktuelle Fassung.'],
  ['fortschritt','Dein Fortschritt wurde eingetragen.'],
  ['fortschritt-entfernt','Der Verlaufseintrag wurde entfernt.'],
  ['fortschritt-ungueltig','Wähle einen Fortschritt zwischen 0 und 100 Prozent und ein Datum bis heute.'],
  ['eingaben','Prüfe den Namen, den nächsten Schritt und das Zieldatum.'],
  ['fehler','Deine Änderung konnte nicht gespeichert werden.']
]);

export default async function DevelopmentGoalPage({ params,searchParams }: {
  params:Promise<{id:string}>;searchParams:Promise<{meldung?:string|string[];seite?:string|string[];aufgabe?:string|string[];aufgabeId?:string|string[];aufgabenSeite?:string|string[]}>
}) {
  const member=await requireRunaMember();
  const { supabase,user }=member;
  const [{id},{meldung,seite,aufgabe,aufgabeId,aufgabenSeite}]=await Promise.all([params,searchParams]);
  if(!developmentId(id)) notFound();
  const page=developmentPage(seite);
  const start=(page-1)*developmentPageSize;
  const [goalResult,checkIns]=await Promise.all([
    supabase.from(developmentGoalTable).select(goalFields).eq('id',id).eq('user_id',user.id).maybeSingle(),
    supabase.from(developmentCheckInTable).select(checkInFields,{count:'exact'}).eq('goal_id',id).eq('user_id',user.id)
      .order('recorded_on',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false})
      .range(start,start+developmentPageSize-1)
  ]);
  if(goalResult.error) return <section className={styles.members}><Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
    <p role="alert">Dein Ziel konnte nicht geladen werden.</p></section>;
  if(!goalResult.data) notFound();
  const goal=goalResult.data as DevelopmentGoal;
  const [source] = isMaterialSlug(goal.learning_slug) ? await getCourseCatalogue(member, goal.learning_slug).catch(() => []) : [];
  const entries=(checkIns.data??[]) as DevelopmentCheckIn[];
  const message=typeof meldung==='string'?messages.get(meldung):null;
  const today=calendarDateKey(new Date());
  const latest=page===1&&!checkIns.error ? entries[0] : null;
  return <section className={styles.members}>
    <Link href={developmentPlanPath}>Mein Entwicklungsplan</Link>
    <h1 className={styles.developmentTitle}>{goal.title}</h1>
    {goal.source_title&&<p>Impuls aus deiner Kompass-Auswertung · {goal.source_title}</p>}
    {source?.can_open && <p>Lerninhalt · <Link href={`/mitglieder/kursmaterial/${source.slug}`}>{source.title}</Link></p>}
    {message&&<p className={styles.notice} role="status">{message}</p>}
    {page===1&&<GrowthSharing context="goal" highlight={goal.title} day={latest?.recorded_on}
      progress={latest ? latest.progress+' % Fortschritt' : undefined}/>}

    <section className={styles.profile} aria-labelledby="update-development-goal">
      <h2 id="update-development-goal">Ziel bearbeiten</h2>
      <form action={editDevelopmentGoal.bind(null,id,goal.revision)}>
        <GoalFields goal={goal}/>
        <button type="submit" className={styles.secondary}>Ziel speichern</button>
      </form>
    </section>

    <GoalTasks goalId={id} page={developmentPage(aufgabenSeite)} status={aufgabe} focusTaskId={developmentId(aufgabeId) ? aufgabeId : undefined} />

    <section className={styles.profile} aria-labelledby="record-development-progress">
      <h2 id="record-development-progress">Fortschritt festhalten</h2>
      <form action={recordDevelopmentProgress.bind(null,id,crypto.randomUUID())}>
        <label>Datum
          <input type="date" name="recordedOn" min="1900-01-01" max={today} defaultValue={today} required/>
        </label>
        <label>Fortschritt in Prozent
          <input type="number" name="progress" min={0} max={100} step={1} defaultValue={page===1?entries[0]?.progress:undefined} required/>
        </label>
        <label>Persönliche Notiz
          <textarea name="note" rows={3} maxLength={1200}/>
        </label>
        <button type="submit" className={styles.primary}>Fortschritt speichern</button>
      </form>
    </section>

    <section className={styles.profile} aria-labelledby="development-progress-history">
      <h2 id="development-progress-history">Verlauf</h2>
      {checkIns.error ? <p role="alert">Der Verlauf konnte nicht geladen werden.</p> : entries.length===0 ? (
        <p>{page===1?'Du hast noch keinen Fortschritt eingetragen.':'Auf dieser Seite gibt es keine Einträge.'}</p>
      ) : <ul className={styles.materialCards}>{entries.map(entry=><li key={entry.id} className={styles.card}>
        <h3>{formatDevelopmentDate(entry.recorded_on)}</h3>
        <p><progress className={styles.developmentProgress} max={100} value={entry.progress} aria-label="Erfasster Fortschritt"/>{' '}{entry.progress} %</p>
        {entry.note&&<p className={styles.materialText}>{entry.note}</p>}
        <details className={styles.savedPreview}><summary>Verlaufseintrag entfernen</summary>
          <form action={removeDevelopmentProgress.bind(null,id,entry.id)}>
            <button type="submit" className={styles.secondary}>Eintrag endgültig entfernen</button>
          </form>
        </details>
      </li>)}</ul>}
      <PlanPages page={page} total={checkIns.count??0} path={developmentPlanPath+'/'+id}/>
    </section>

    <details className={styles.savedPreview}><summary>Ziel entfernen</summary>
      <form action={removeDevelopmentGoal.bind(null,id)} className={styles.materialActions}>
        <p>Beim Entfernen werden auch alle Aufgaben und Verlaufseinträge zu diesem Ziel gelöscht.</p>
        <button type="submit" className={styles.secondary}>Ziel endgültig entfernen</button>
      </form>
    </details>
  </section>;
}
