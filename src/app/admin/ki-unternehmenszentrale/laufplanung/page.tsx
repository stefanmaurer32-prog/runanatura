import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { agentsFor,hubPath,intervals,type AgentSettings } from '../../../../lib/ai-hub/config';
import { listAgentSchedules,scheduleMessages,type AgentSchedule,type ScheduleStatus } from '../../../../lib/ai-hub/schedules';
import { hubStore,readHub } from '../../../../lib/ai-hub/store';
import { tasksPath } from '../../../../lib/ai-hub/tasks';
import { calendarDateKey } from '../../../../lib/zurich-calendar';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import { saveSchedule,takeSchedule } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'KI-Laufplanung | RUNA NATURA',robots:{index:false,follow:false},referrer:'no-referrer'};
const day = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeZone:'UTC'});

function DateLabel({value}: {value:string}) {
  return <time dateTime={value}>{day.format(new Date(value+'T12:00:00Z'))}</time>;
}

function Plan({id,settings,plan,today,hubRevision}: {
  id:string;settings:AgentSettings;plan?:AgentSchedule;today:string;hubRevision:number
}) {
  const eligible = settings.enabled && settings.cadence!=='manual';
  const active = eligible && plan?.active && plan.cadence===settings.cadence;
  const due = active && plan.next_on<=today;
  const save = saveSchedule.bind(null,id,plan?.revision??0,hubRevision);
  const minStart = plan?.last_due_on===today
    ? new Date(Date.parse(today+'T00:00:00Z')+86_400_000).toISOString().slice(0,10)
    : today;
  const suggestedStart = plan && plan.next_on>=minStart ? plan.next_on : minStart;

  return <article id={'plan-'+id} className={styles.card} aria-labelledby={'plan-title-'+id}>
    <h2 id={'plan-title-'+id}>{settings.name}</h2>
    <p>{intervals[settings.cadence]} · <Link href={hubPath+'?agent='+id+'#ki-team'}>Agent konfigurieren</Link></p>
    {active ? <p><strong>{due ? 'Fälliger Termin' : 'Nächster Termin'}</strong> · <DateLabel value={plan.next_on}/></p>
      : !eligible ? <p>Für die Planung braucht der Agent ein aktives Profil mit einem wiederkehrenden Intervall.</p>
      : plan?.active ? <p>Das Intervall wurde geändert. Lege einen neuen Starttermin fest.</p>
      : <p>{plan ? 'Planung pausiert' : 'Starttermin fehlt'}</p>}
    {due && <form className={styles.materialActions} action={takeSchedule.bind(null,id,plan.revision,hubRevision)}>
      <button className={styles.primary}>Termin als Aufgabe übernehmen</button>
    </form>}
    {plan?.last_task_id && plan.last_due_on && <p>
      <Link href={tasksPath+'?aufgabe='+plan.last_task_id+'#aufgabe'}>Letzte übernommene Aufgabe</Link>{' · '}
      <DateLabel value={plan.last_due_on}/>
    </p>}
    {eligible && <form className={local.form} action={save}>
      <label>{plan ? 'Neuer Starttermin' : 'Starttermin'}
        <input type="date" name="start" min={minStart} max="9999-12-31" defaultValue={suggestedStart} required/>
      </label>
      <button className={styles.secondary} name="operation" value="save">Termin speichern</button>
    </form>}
    {plan?.active && <form className={styles.materialActions} action={save}>
      <button className={styles.secondary} name="operation" value="pause">Planung pausieren</button>
    </form>}
  </article>;
}

export default async function SchedulesPage({searchParams}: {searchParams:Promise<{meldung?:string}>}) {
  const [admin,db] = await Promise.all([requireAdminSectionUser(),hubStore()]);
  const [plans,stored,params] = await Promise.all([listAgentSchedules(admin).catch(()=>null),readHub(db).catch(()=>null),searchParams]);
  const message = typeof params.meldung==='string' && Object.hasOwn(scheduleMessages,params.meldung)
    ? scheduleMessages[params.meldung as ScheduleStatus] : null;
  const today = calendarDateKey(new Date());
  const byAgent = new Map(plans?.map(plan=>[plan.agent_id,plan]));
  const agents = stored ? agentsFor(stored.config).filter(({id,settings})=>byAgent.has(id)||(settings.enabled&&settings.cadence!=='manual')) : [];

  return <section className={`${styles.members} ${local.hub}`}>
    <nav className={styles.materialActions} aria-label="Laufplanung">
      <Link href={hubPath}>Zur KI-Unternehmenszentrale</Link>
      <Link href={tasksPath}>Aufgaben &amp; Freigaben</Link>
    </nav>
    <h1>Laufplanung</h1>
    <p>Übernimm einen fälligen Termin als Empfehlung zur Prüfung. Danach rückt die Planung auf den nächsten Termin vor. Überfällige Wiederholungen werden dabei übersprungen.</p>
    {message && <p className={styles.notice} role="status">{message}</p>}
    {!plans || !stored ? <p role="alert">Die Laufplanung konnte gerade nicht geladen werden.</p>
      : agents.length ? <div className={local.overview}>{agents.map(agent=><Plan key={agent.id} {...agent}
        plan={byAgent.get(agent.id)} today={today} hubRevision={stored.revision}/>)}</div>
      : <p>Aktiviere im <Link href={hubPath+'#ki-team'}>KI-Team</Link> einen Agenten und wähle ein tägliches, wöchentliches, monatliches oder quartalsweises Intervall.</p>}
  </section>;
}
