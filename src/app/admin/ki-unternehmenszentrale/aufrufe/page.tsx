import type { Metadata } from 'next';
import Link from 'next/link';
import { agentProfiles,agentsFor,classifications,hubPath } from '../../../../lib/ai-hub/config';
import { listRunLog,runLogFilters,runLogPath,runOperations,runPageHref } from '../../../../lib/ai-hub/run-log';
import { hubStore,readHub } from '../../../../lib/ai-hub/store';
import { formatSwissInteger } from '../../../../lib/format-swiss-integer';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import tables from '../kennzahlen/kennzahlen.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'Modellaufrufe | RUNA NATURA',robots:{index:false,follow:false},referrer:'no-referrer'};
const date = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});
const usd = new Intl.NumberFormat('de-CH',{style:'currency',currency:'USD',maximumFractionDigits:8});

export default async function RunLogPage({searchParams}: {searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const [db,params] = await Promise.all([hubStore(),searchParams]);
  const filters = runLogFilters(params);
  const [log,stored] = await Promise.all([listRunLog(db,filters).catch(()=>null),readHub(db).catch(()=>null)]);
  const agents = stored
    ? agentsFor(stored.config).map(({id,settings})=>[id,settings.name] as const)
    : agentProfiles.map(([id,name])=>[id,name] as const);
  const agentNames = new Map<string,string>(agents);

  return <section className={`${styles.members} ${local.hub}`}>
    <Link href={hubPath+'#verlauf'}>Zum Aktivitätsprotokoll</Link>
    <h1>Modellaufrufe</h1>
    <p>Das Protokoll zeigt technische Angaben zu gesendeten Modellversuchen. Beträge in USD stammen aus der jeweiligen API-Antwort.</p>
    {filters.group ? <p><strong>Aufrufe eines einzelnen Laufs</strong> · <Link href={runLogPath}>Alle Modellaufrufe</Link></p> : <form action={runLogPath} className={local.form}>
      <div className={local.columns}>
        <label>Anbietername<input name="anbieter" type="search" defaultValue={filters.provider} maxLength={120}/></label>
        <label>Modell-ID<input name="modell" type="search" defaultValue={filters.model} maxLength={180}/></label>
      </div>
      <div className={local.columns}>
        <label>Art des Aufrufs<select name="art" defaultValue={filters.operation}>
          <option value="">Alle Aufrufarten</option>
          {Object.entries(runOperations).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Agent<select name="agent" defaultValue={filters.agent}>
          <option value="">Alle Agenten</option>
          {agents.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Ergebnis<select name="ergebnis" defaultValue={filters.outcome}>
          <option value="">Alle Ergebnisse</option>
          <option value="success">Antwort erhalten</option>
          <option value="failure">Fehlgeschlagen</option>
        </select></label>
      </div>
      <div className={styles.materialActions}>
        <button className={styles.primary}>Filtern</button>
        <Link href={runLogPath}>Filter zurücksetzen</Link>
      </div>
    </form>}
    {!log ? <p role="alert">Die Modellaufrufe konnten gerade nicht geladen werden.</p> : log.entries.length ? <>
      <div className={tables.tableWrap} role="region" aria-label="Protokollierte Modellaufrufe" tabIndex={0}>
        <table className={tables.table}>
          <thead><tr>
            <th scope="col">Zeitpunkt</th><th scope="col">Anbieter und Modell</th><th scope="col">Aufruf und Agent</th>
            <th scope="col">Datenstufe und Freigabe</th><th scope="col">Ergebnis</th><th scope="col">Dauer</th><th scope="col">Gemeldete Kosten</th>
          </tr></thead>
          <tbody>{log.entries.map(entry=>{
            const operation = entry.operation ? runOperations[entry.operation] : 'Früherer Aufruf';
            const agent = entry.agent_id ? agentNames.get(entry.agent_id)??entry.agent_id : null;
            return <tr key={entry.id}>
              <td><time dateTime={entry.created_at}>{date.format(new Date(entry.created_at))}</time>
                {entry.group_id && !filters.group && <><br/><Link href={runLogPath+'?lauf='+entry.group_id}>Lauf öffnen</Link></>}
                {filters.group && entry.attempt && <><br/>Versuch {entry.attempt}</>}
              </td>
              <td className={local.runLogModel}><strong>{entry.provider}</strong><br/>{entry.model}</td>
              <td>{operation}{agent && agent!==operation && <><br/>{agent}</>}</td>
              <td>{entry.data_level ? classifications[entry.data_level] : 'Nicht erfasst'}
                {entry.external_approved!==null && <><br/>{entry.external_approved ? 'Externe Freigabe erteilt' : 'Lokal'}</>}
              </td>
              <td>{entry.success ? 'Antwort erhalten' : 'Fehlgeschlagen'}</td>
              <td>{formatSwissInteger(entry.ms)} ms</td>
              <td>{entry.cost_usd===null ? 'Keine Angabe' : usd.format(entry.cost_usd)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {(filters.page>1||log.more) && <nav className={styles.materialActions} aria-label="Seiten der Modellaufrufe">
        {filters.page>1 && <Link href={runPageHref(filters,filters.page-1)}>Vorherige Seite</Link>}
        {log.more && <Link href={runPageHref(filters,filters.page+1)}>Nächste Seite</Link>}
      </nav>}
    </> : <p>Für diese Auswahl gibt es keine protokollierten Modellaufrufe.</p>}
  </section>;
}
