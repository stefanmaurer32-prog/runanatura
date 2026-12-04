import Link from 'next/link';
import { hubPath,type HubConfig } from '../../../../lib/ai-hub/config';
import { collaborationAgents,listTaskReviews,reviewFailures,reviewPageSize } from '../../../../lib/ai-hub/task-reviews';
import type { Task } from '../../../../lib/ai-hub/tasks';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import { runTaskReview } from './collaboration';
import ReviewSubmit from './ReviewSubmit';

const date = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});

export default function Collaboration({task,hub,history,page,pageHref,agentNames}: {
  task:Task;hub:{config:HubConfig;revision:number}|null;
  history:Awaited<ReturnType<typeof listTaskReviews>>|null;page:number;pageHref:(page:number)=>string;
  agentNames:Map<string,string>;
}) {
  if (task.status!=='in_progress' && !history?.rows.length && page===1) return null;
  const agents = hub ? collaborationAgents(hub.config) : [];
  const author = agents.find(agent=>agent.id===task.agent_id);
  const reviewers = agents.filter(agent=>agent.id!==task.agent_id);
  const running = history?.rows.some(run=>run.status==='running' && Date.parse(run.expires_at)>Date.now());
  const name = (agent: string) => agentNames.get(agent)??agent;
  return <section id="agentenlauf" className={`${styles.card} ${local.collaboration}`} aria-labelledby="agentenlauf-titel">
    <h3 id="agentenlauf-titel">KI-Zusammenarbeit</h3>
    {task.status==='in_progress' && page===1 && <>
      <p>Der zugewiesene Agent erstellt einen Vorschlag. Ein zweiter Agent prüft ihn. Beide Ergebnisse erscheinen hier zur Prüfung.</p>
      {!history || !hub ? <p role="alert">Die Agentenläufe konnten gerade nicht geladen werden.</p>
        : running ? <p role="status">Ein Agentenlauf ist bereits aktiv. Lade die Seite für den aktuellen Stand neu.</p>
        : author && reviewers.length>0 ? <form className={local.form} action={runTaskReview.bind(null,task.id,task.revision,hub.revision)}>
          <p>Vorschlag von {author.name}</p>
          <label>Prüfender Agent<select name="reviewer" required defaultValue="">
            <option value="">Agent auswählen</option>
            {reviewers.map(agent=><option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select></label>
          <ReviewSubmit/>
        </form> : <p>Für den Lauf braucht die Aufgabe einen zugewiesenen Agenten und einen zweiten Agenten zur Prüfung. Beide brauchen ein aktives, für vertrauliche Daten freigegebenes lokales Modell. <Link href={hubPath+'#ki-team'}>KI-Team öffnen</Link></p>}
    </>}
    {history?.rows.map(run=>{
      const expired = run.status==='running' && Date.parse(run.expires_at)<=Date.now();
      const status = run.status==='completed' ? 'Abgeschlossen' : expired ? 'Abgelaufen' : run.status==='failed' ? 'Fehlgeschlagen' : 'Läuft';
      return <details key={run.id} className={styles.savedPreview}>
        <summary>{status} · <time dateTime={run.started_at}>{date.format(new Date(run.started_at))}</time></summary>
        <p>{name(run.author_agent)} und {name(run.reviewer_agent)} · Aufgabenfassung {run.task_revision}</p>
        {run.failure && <p>{reviewFailures[run.failure]}</p>}
        {run.proposal && <>
          <h4>Vorschlag von {name(run.author_agent)}</h4>
          <p className={styles.materialText}>{run.proposal}</p>
        </>}
        {run.review && <>
          <h4>Prüfung durch {name(run.reviewer_agent)}</h4>
          <p className={styles.materialText}>{run.review}</p>
        </>}
      </details>;
    })}
    {history && (page>1 || page*reviewPageSize<history.count) && <nav className={styles.materialActions} aria-label="Seiten der Agentenläufe">
      {page>1 && <Link href={pageHref(page-1)}>Neuere Läufe</Link>}
      {page*reviewPageSize<history.count && <Link href={pageHref(page+1)}>Ältere Läufe</Link>}
    </nav>}
  </section>;
}
