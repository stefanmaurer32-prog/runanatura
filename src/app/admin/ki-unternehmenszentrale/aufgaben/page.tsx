import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { agentsFor, hubPath, providerId } from '../../../../lib/ai-hub/config';
import { hubStore, readHub } from '../../../../lib/ai-hub/store';
import { schedulesPath } from '../../../../lib/ai-hub/schedules';
import { listTaskReviews, reviewMessages } from '../../../../lib/ai-hub/task-reviews';
import {
  eventPageSize,listTaskAssignees,listTasks,priorities,readTask,readTaskEvents,taskActions,taskPageSize,taskStatuses,taskTransitions,tasksPath,
  type Task,type TaskEvent,type TaskStatus
} from '../../../../lib/ai-hub/tasks';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import { moveTask, saveTask } from './actions';
import Collaboration from './Collaboration';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'Aufgaben & Freigaben | RUNA NATURA',robots:{index:false,follow:false},referrer:'no-referrer'};
const date = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});
const day = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeZone:'UTC'});
const summary = new Map([
  ['gespeichert','Die Aufgabe wurde gespeichert.'],
  ['status','Der Status der Aufgabe wurde aktualisiert.'],
  ['zeitplan','Der Termin wurde als Empfehlung übernommen.'],
  ['uebernommen','Der Hinweis ist als Aufgabe verfügbar. Ein bereits offener Eintrag wird weiterverwendet.'],
  ['hinweis-fehlt','Der Hinweis ist nicht mehr verfügbar.'],
  ['bereits-offen','Für diesen Hinweis gibt es bereits eine offene Aufgabe.'],
  ['ungueltig','Prüfe Titel, Datum und Zuweisung.'],
  ['konflikt','Die Aufgabe hat sich inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['fehler','Die Änderung konnte gerade nicht gespeichert werden.']
]);
const options = (labels: Record<string,string>) => Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>);
const pageNumber = (value: string|undefined) => value && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;

function eventTitle(event: TaskEvent) {
  if (event.event_kind==='created') return 'Aufgabe erfasst';
  if (event.event_kind==='edited') return 'Aufgabe bearbeitet';
  if (event.from_status==='review' && event.to_status==='planned') return 'Freigabe erteilt';
  if (event.to_status==='rejected') return 'Freigabe abgelehnt';
  return taskStatuses[event.to_status];
}

type Labels = { admin: Map<string,string>; agents: Map<string,string> };
function TaskForm({ task, labels }: { task?: Task; labels: Labels }) {
  return <form action={saveTask.bind(null,task?.id??'',task?.revision??0)} className={local.form}>
    <label>Titel<input name="title" defaultValue={task?.title} maxLength={140} required /></label>
    <label>Beschreibung<textarea name="details" defaultValue={task?.details} rows={5} maxLength={5000} /></label>
    <div className={local.columns}>
      <label>Priorität<select name="priority" defaultValue={task?.priority??'normal'}>{options(priorities)}</select></label>
      <label>Zieldatum<input type="date" name="due" defaultValue={task?.due_on??''} /></label>
    </div>
    <div className={local.columns}>
      <label>Verantwortliches Admin-Konto<select name="owner" defaultValue={task?.assignee_id??''}>
        <option value="">Kein Konto zugewiesen</option>
        {task?.assignee_id && !labels.admin.has(task.assignee_id) && <option value={task.assignee_id} disabled>Vorheriges Konto nicht verfügbar</option>}
        {[...labels.admin].map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>KI-Agent<select name="agent" defaultValue={task?.agent_id??''}>
        <option value="">Kein Agent zugewiesen</option>
        {[...labels.agents].map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
    </div>
    <button className={styles.primary}>Aufgabe speichern</button>
  </form>;
}

function showOwner(labels: Labels,id: string|null) {
  return id ? labels.admin.get(id) ?? 'Vorheriges Admin-Konto' : 'Kein Admin-Konto zugewiesen';
}

export default async function TasksPage({searchParams}: {searchParams:Promise<{
  status?:string;q?:string;seite?:string;aufgabe?:string;verlauf?:string;laeufe?:string;meldung?:string;agentenlauf?:string
}>}) {
  const admin = await requireAdminSectionUser();
  const params = await searchParams;
  const status = typeof params.status==='string' && Object.hasOwn(taskStatuses,params.status) ? params.status as TaskStatus : undefined;
  const query = typeof params.q==='string' ? params.q.trim().slice(0,100) : '';
  const page = pageNumber(params.seite), historyPage = pageNumber(params.verlauf), runPage = pageNumber(params.laeufe);
  const id = typeof params.aufgabe==='string' && providerId(params.aufgabe) ? params.aufgabe : '';
  const [listing,task,history,assignees,hub,reviews] = await Promise.all([
    listTasks(admin,{status,query,page}).catch(()=>null),
    id ? readTask(admin,id).catch(()=>null) : null,
    id ? readTaskEvents(admin,id,historyPage).catch(()=>null) : null,
    listTaskAssignees(admin).catch(()=>null),
    hubStore().then(readHub).catch(()=>null),
    id ? listTaskReviews(admin,id,runPage).catch(()=>null) : null
  ]);
  const labels: Labels = {admin:new Map(assignees?.map(account=>[account.id,account.label])),
    agents:new Map(agentsFor(hub?.config??{agents:{},providers:[],changes:[]}).map(agent=>[agent.id,agent.settings.name]))};
  const message = typeof params.agentenlauf==='string' && Object.hasOwn(reviewMessages,params.agentenlauf)
    ? reviewMessages[params.agentenlauf as keyof typeof reviewMessages]
    : typeof params.meldung==='string' ? summary.get(params.meldung) : undefined;
  const editable = task?.status==='recommendation'||task?.status==='review';
  const href = ({ nextStatus=status,nextPage=1,taskId='',eventPage=1,reviewPage }: {
    nextStatus?:TaskStatus|null;nextPage?:number;taskId?:string;eventPage?:number;reviewPage?:number
  }={}) => {
    const url = new URLSearchParams();
    if (nextStatus) url.set('status',nextStatus);
    if (query) url.set('q',query);
    if (nextPage>1) url.set('seite',String(nextPage));
    if (taskId) url.set('aufgabe',taskId);
    if (eventPage>1) url.set('verlauf',String(eventPage));
    if (reviewPage && reviewPage>1) url.set('laeufe',String(reviewPage));
    return tasksPath+(url.size?'?'+url:'')+(reviewPage?'#agentenlauf':eventPage>1?'#verlauf':taskId?'#aufgabe':'#aufgabenliste');
  };
  return <section className={`${styles.members} ${local.hub}`}>
    <Link href={hubPath}>Zur KI-Unternehmenszentrale</Link>
    <h1>Aufgaben &amp; Freigaben</h1>
    <Link href={schedulesPath}>Zur Laufplanung</Link>
    <p>Aufgaben werden manuell bearbeitet. Eine Freigabe setzt die Aufgabe auf Geplant.</p>
    {message && <p className={styles.notice} role="status">{message}</p>}
    <div className={styles.materialActions}><Link href={href({taskId:'neu'})}>Aufgabe anlegen</Link></div>
    {id && !task && <p role="alert">Diese Aufgabe ist nicht verfügbar.</p>}
    {(task || params.aufgabe==='neu') && <section id="aufgabe" className={styles.view} aria-labelledby="aufgabe-titel">
      <h2 id="aufgabe-titel">{task?.title??'Neue Aufgabe'}</h2>
      {task && <p><strong>{taskStatuses[task.status]}</strong> · Priorität {priorities[task.priority]}</p>}
      {(!task||editable) && assignees && <TaskForm key={task?task.id+':'+task.revision:'new'} task={task??undefined} labels={labels}/>}
      {(!task||editable) && !assignees && <p role="alert">Die Admin-Konten konnten gerade nicht geladen werden. Lade die Seite neu.</p>}
      {task && !editable && <div>
        {task.details && <p className={styles.materialText}>{task.details}</p>}
        <p>{showOwner(labels,task.assignee_id)} · {task.agent_id ? labels.agents.get(task.agent_id) : 'Kein Agent zugewiesen'}</p>
        {task.due_on && <p>Zieldatum <time dateTime={task.due_on}>{day.format(new Date(task.due_on+'T00:00:00Z'))}</time></p>}
      </div>}
      {task && <section className={styles.card} aria-labelledby="aufgabe-aktion">
        <h3 id="aufgabe-aktion">Status ändern</h3>
        <form key={task.id+':'+task.revision} action={moveTask.bind(null,task.id,task.revision)} className={local.form}>
          <label>Aktion<select name="operation" defaultValue="" required>
            <option value="">Aktion auswählen</option>
            {taskTransitions[task.status].map(action=><option key={action} value={action}>{taskActions[action]}</option>)}
          </select></label>
          <label>Notiz zum Verlauf (optional)<textarea name="note" rows={2} maxLength={600} /></label>
          <button className={styles.secondary}>Status aktualisieren</button>
        </form>
      </section>}
      {task && <Collaboration task={task} hub={hub} history={reviews} page={runPage}
        pageHref={reviewPage=>href({taskId:task.id,reviewPage})} agentNames={labels.agents}/>}
      {task && <section id="verlauf" aria-labelledby="aufgabe-verlauf">
        <h3 id="aufgabe-verlauf">Verlauf</h3>
        {history ? <ul className={local.log}>{history.rows.map(event=><li key={event.id}>
          <strong>{eventTitle(event)}</strong> · <time dateTime={event.created_at}>{date.format(new Date(event.created_at))}</time> · {event.actor_id ? labels.admin.get(event.actor_id)??'Vorheriges Admin-Konto' : 'Konto nicht mehr verfügbar'}
          {event.note && <p className={styles.materialText}>{event.note}</p>}
        </li>)}</ul> : <p role="alert">Der Verlauf konnte gerade nicht geladen werden.</p>}
        {history && (historyPage>1 || historyPage*eventPageSize<history.count) && <nav className={styles.materialActions} aria-label="Seiten des Verlaufs">
          {historyPage>1 && <Link href={href({taskId:task.id,eventPage:historyPage-1})}>Neuere Einträge</Link>}
          {historyPage*eventPageSize<history.count && <Link href={href({taskId:task.id,eventPage:historyPage+1})}>Ältere Einträge</Link>}
        </nav>}
      </section>}
    </section>}

    <section id="aufgabenliste" className={styles.view} aria-labelledby="aufgabenliste-titel">
      <h2 id="aufgabenliste-titel">Aufgabenübersicht</h2>
      <nav className={`${styles.materialActions} ${local.taskTabs}`} aria-label="Aufgaben nach Status">
        <Link href={href({nextStatus:null})} aria-current={!status?'page':undefined}>Alle Aufgaben</Link>
        {Object.entries(taskStatuses).map(([key,label])=><Link href={href({nextStatus:key as TaskStatus})}
          aria-current={status===key?'page':undefined} key={key}>{label}</Link>)}
      </nav>
      <form method="get" action={tasksPath+'#aufgabenliste'} className={`${local.form} ${local.taskSearch}`}>
        {status && <input type="hidden" name="status" value={status} />}
        <label>Aufgaben nach Titel suchen<input type="search" name="q" defaultValue={query} maxLength={100} /></label>
        <button className={styles.secondary}>Suchen</button>
      </form>
      {!listing ? <p role="alert">Die Aufgaben konnten gerade nicht geladen werden.</p>
        : listing.rows.length ? <ul className={local.overview}>{listing.rows.map(item=><li className={styles.card} key={item.id}>
          <Link href={href({taskId:item.id,nextPage:page})}>{item.title}</Link>
          <span>{taskStatuses[item.status]} · Priorität {priorities[item.priority]}</span>
          {item.due_on && <span>Zieldatum <time dateTime={item.due_on}>{day.format(new Date(item.due_on+'T00:00:00Z'))}</time></span>}
          {item.agent_id && <span>KI-Agent · {labels.agents.get(item.agent_id)??item.agent_id}</span>}
        </li>)}</ul> : <p>Für diese Auswahl gibt es keine Aufgaben.</p>}
      {listing && (page>1 || page*taskPageSize<listing.count) && <nav className={styles.materialActions} aria-label="Seiten der Aufgabenübersicht">
        {page>1 && <Link href={href({nextPage:page-1})}>Vorherige Seite</Link>}
        {page*taskPageSize<listing.count && <Link href={href({nextPage:page+1})}>Nächste Seite</Link>}
      </nav>}
    </section>
  </section>;
}
