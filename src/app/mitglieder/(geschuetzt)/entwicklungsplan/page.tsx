import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentCheckInTable, developmentGoalTable, developmentPage, developmentPageSize,
  developmentPlanPath, formatDevelopmentDate, goalFields, type DevelopmentGoal } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import { createDevelopmentGoal } from './actions';
import GoalFields from './GoalFields';
import GrowthSharing from '../../../../components/growth/GrowthSharing';
import PlanPages from './PlanPages';
import UpcomingTasks from './UpcomingTasks';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title:'Mein Entwicklungsplan | RUNA NATURA',robots:{index:false,follow:false} };

const messages = new Map([
  ['formular','Dieses Formular wurde bereits verwendet. Erfasse das Ziel erneut.'],
  ['eingaben','Prüfe den Namen, den nächsten Schritt und das Zieldatum.'],
  ['fehler','Dein Entwicklungsplan konnte nicht aktualisiert werden.'],
  ['entfernt','Das Ziel und seine Verlaufseinträge wurden entfernt.'],
  ['vorhanden','Dieses Ziel aus der Auswertung ist bereits in deinem Entwicklungsplan.']
]);

export default async function DevelopmentPlan({ searchParams }: {
  searchParams:Promise<{meldung?:string|string[];seite?:string|string[]}>
}) {
  const member = await requireRunaMember();
  const { supabase,user } = member;
  const { meldung,seite } = await searchParams;
  const page = developmentPage(seite);
  const start = (page-1)*developmentPageSize;
  const { data,error,count } = await supabase.from(developmentGoalTable)
    .select(`${goalFields},${developmentCheckInTable}(progress,recorded_on)`,{count:'exact'})
    .eq('user_id',user.id).order('created_at',{ascending:false}).order('id',{ascending:false})
    .order('recorded_on',{referencedTable:developmentCheckInTable,ascending:false})
    .order('created_at',{referencedTable:developmentCheckInTable,ascending:false})
    .order('id',{referencedTable:developmentCheckInTable,ascending:false})
    .limit(1,{referencedTable:developmentCheckInTable}).range(start,start+developmentPageSize-1);
  const goals = (data??[]) as DevelopmentGoal[];
  const message = typeof meldung==='string'?messages.get(meldung):null;
  return <section className={styles.members}>
    <Link href="/mitglieder/kompass-ergebnisse">Meine Kompass-Auswertungen</Link>
    <h1>Mein Entwicklungsplan</h1>
    <Link href="/mitglieder/entwicklung">Entwicklungsverlauf und Auszeichnungen</Link>
    <GrowthSharing/>
    {message && <p className={styles.notice} role="status">{message}</p>}
    <UpcomingTasks member={member} />
    <section className={styles.profile} aria-labelledby="new-development-goal">
      <h2 id="new-development-goal">Eigenes Ziel erfassen</h2>
      <form action={createDevelopmentGoal.bind(null,crypto.randomUUID())}>
        <GoalFields/>
        <button type="submit" className={styles.primary}>Ziel hinzufügen</button>
      </form>
    </section>
    <section className={styles.profile} aria-labelledby="goals-list">
      <h2 id="goals-list">Meine Ziele</h2>
      {error ? <p role="alert">Deine Ziele konnten nicht geladen werden.</p> : goals.length===0 ? (
        <p>{page===1 ? 'Du hast noch kein Ziel erfasst.' : 'Auf dieser Seite gibt es keine Ziele.'}</p>
      ) : <ul className={styles.materialCards}>{goals.map(goal=>{
        const latest=goal.runa_development_check_ins?.[0];
        return <li key={goal.id} className={styles.card}>
          <h3 className={styles.developmentTitle}><Link href={developmentPlanPath+'/'+goal.id}>{goal.title}</Link></h3>
          {goal.next_step&&<p className={styles.materialText}>{goal.next_step}</p>}
          {goal.target_on&&<p>Zieldatum · {formatDevelopmentDate(goal.target_on)}</p>}
          {latest ? <p><progress className={styles.developmentProgress} value={latest.progress} max={100} aria-label="Zuletzt erfasster Fortschritt"/>
            {' '}{latest.progress} % · {formatDevelopmentDate(latest.recorded_on)}</p> : <p>Fortschritt noch offen</p>}
        </li>;
      })}</ul>}
      <PlanPages page={page} total={count??0} path={developmentPlanPath}/>
    </section>
  </section>;
}
