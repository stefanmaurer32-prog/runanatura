import type { Metadata } from 'next';
import Link from 'next/link';
import {
  agentModes, agentsFor, catalogue, classifications, highestMonthlyCallLimit, hubPath, intervals, permitted, providerKinds, providerId,
  type AgentSettings, type Provider
} from '../../../lib/ai-hub/config';
import { hubStore, readHub, recentRuns } from '../../../lib/ai-hub/store';
import { knowledgePath } from '../../../lib/ai-hub/knowledge';
import { businessOverviewPath } from '../../../lib/ai-hub/business-overview';
import { businessAnalystAgentId, businessAnalystPath } from '../../../lib/ai-hub/business-analyst';
import { readMonthlyUsage } from '../../../lib/ai-hub/model-usage';
import { formatSwissInteger } from '../../../lib/format-swiss-integer';
import { runLogPath } from '../../../lib/ai-hub/run-log';
import { schedulesPath } from '../../../lib/ai-hub/schedules';
import { tasksPath } from '../../../lib/ai-hub/tasks';
import styles from '../../mitglieder/members.module.css';
import local from './hub.module.css';
import ModelComparison, { type ComparisonOption } from './ModelComparison';
import { providerOperation, updateAgent, updateProvider } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'KI-Unternehmenszentrale | RUNA NATURA', robots: { index: false, follow: false }, referrer: 'no-referrer' };
const date = new Intl.DateTimeFormat('de-CH',{ dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Zurich' });

function SelectOptions({ values }: { values: Record<string,string> }) {
  return Object.entries(values).map(([value,label])=><option value={value} key={value}>{label}</option>);
}

function MonthlyLimit({limit,used}: {limit?:number|null;used:number|null}) {
  return <>
    <label>Modellaufrufe pro Monat
      <input name="monthlyCalls" type="number" inputMode="numeric" min={0} max={highestMonthlyCallLimit}
        step={1} defaultValue={limit??''}/>
    </label>
    <p>Leer bedeutet ohne eigenes Limit. Mit 0 werden Aufrufe gesperrt.</p>
    {used===null ? <p>Der aktuelle Aufrufstand konnte nicht geladen werden.</p>
      : <p>Modellaufrufe in diesem Monat · {formatSwissInteger(used)}
        {limit!=null && ' · Limit '+formatSwissInteger(limit)}
        {limit!=null && used>=limit && ' · Limit erreicht'}</p>}
  </>;
}

function AgentForm({ id, settings, revision, options, used }: { id: string; settings: AgentSettings; revision: number; options: ComparisonOption[]; used:number|null }) {
  return <section className={styles.card} aria-label="Agent konfigurieren">
    <h3>{settings.name} konfigurieren</h3>
    <form action={updateAgent.bind(null,id,revision)} className={local.form}>
      <label>Name<input name="name" defaultValue={settings.name} maxLength={100} required /></label>
      <label>Auftrag und Ziele<textarea name="mission" defaultValue={settings.mission} maxLength={2000} rows={4} required /></label>
      <label>Vorgesehene Datenquellen<textarea name="sources" defaultValue={settings.sources} maxLength={1000} rows={2} /></label>
      <label>Vorgesehenes KI-Modell<select name="model" defaultValue={settings.model}>
        <option value="">Kein Modell gewählt</option>
        {settings.model && !options.some(option=>option.key===settings.model) && <option value={settings.model}>Gespeichert · derzeit nicht verfügbar</option>}
        {options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}
      </select></label>
      <div className={local.columns}>
        <label>Arbeitsweise<select name="mode" defaultValue={settings.mode}><SelectOptions values={agentModes} /></select></label>
        <label>Vorgesehenes Intervall<select name="cadence" defaultValue={settings.cadence}><SelectOptions values={intervals} /></select></label>
      </div>
      <label>Geplantes Monatslimit (CHF)<input name="budget" inputMode="decimal" defaultValue={(settings.budget/100).toFixed(2)} required /></label>
      <MonthlyLimit limit={settings.monthlyCalls} used={used}/>
      <label className={local.toggle}><input type="checkbox" name="enabled" defaultChecked={settings.enabled} /> Agent in der Konfiguration aktiv</label>
      <button className={styles.primary}>Agent speichern</button>
    </form>
  </section>;
}

function ProviderForm({ provider, revision, used }: { provider?: Provider; revision: number; used:number|null }) {
  return <section className={styles.card} aria-label="Anbieter konfigurieren">
    <h3>{provider?.name ?? 'Anbieter hinzufügen'}</h3>
    <form action={updateProvider.bind(null,provider?.id ?? '',revision)} className={local.form}>
      <label>Name<input name="name" defaultValue={provider?.name} maxLength={100} required /></label>
      <label>Anbietertyp<select name="kind" defaultValue={provider?.kind ?? 'openrouter'}><SelectOptions values={providerKinds} /></select></label>
      <label>API-Basisadresse<input name="endpoint" type="url" defaultValue={provider?.endpoint} maxLength={400} /></label>
      <p>OpenRouter nutzt den offiziellen Endpunkt. Für andere Anbieter braucht der Server eine freigegebene HTTPS-Adresse.</p>
      <label>API-Schlüssel<input name="secret" type="password" autoComplete="new-password" maxLength={4096}
        placeholder={provider?.secret ? 'Schlüssel hinterlegt' : 'Schlüssel eingeben'} /></label>
      {provider?.secret && <label className={local.toggle}><input type="checkbox" name="clear" /> Hinterlegten Schlüssel entfernen</label>}
      <div className={local.columns}>
        <label>Höchste zulässige Datenstufe<select name="privacy" defaultValue={provider?.privacy ?? 'public'}><SelectOptions values={classifications} /></select></label>
        <label>Geplantes Monatslimit (CHF)<input name="budget" inputMode="decimal" defaultValue={((provider?.budget??0)/100).toFixed(2)} required /></label>
      </div>
      <MonthlyLimit limit={provider?.monthlyCalls} used={used}/>
      <label>Zusätzliche Modell-IDs, eine pro Zeile<textarea name="models" rows={3} maxLength={18100}
        defaultValue={provider?.models.filter(model=>model.manual).map(model=>model.id).join('\n')}/></label>
      <label className={local.toggle}><input type="checkbox" name="enabled" defaultChecked={provider?.enabled} /> Anbieter für zulässige Modellaufrufe aktivieren</label>
      <button className={styles.primary}>Anbieter speichern</button>
    </form>
    {provider && <>
      {provider.quota && <p>{provider.quota.freeTier ? 'Kostenloser Schlüssel' : 'Schlüssel mit Abrechnung'}
        {provider.quota.remaining !== null && ' · Verbleibendes Schlüssellimit USD '+provider.quota.remaining}</p>}
      <p>{provider.models.length} Modelle verfügbar</p>
      <form action={providerOperation.bind(null,provider.id,revision)} className={styles.materialActions}>
        <button className={styles.secondary} name="operation" value="discover">Verbindung testen und Modelle abrufen</button>
      </form>
      <details className={styles.savedPreview}>
        <summary>Anbieter entfernen</summary>
        <form action={providerOperation.bind(null,provider.id,revision)} className={styles.materialActions}>
          <button className={styles.secondary} name="operation" value="remove">Anbieter und Schlüssel endgültig entfernen</button>
        </form>
      </details>
    </>}
  </section>;
}

export default async function AiHubPage({ searchParams }: {
  searchParams: Promise<{ agent?: string; anbieter?: string; meldung?: string }>;
}) {
  const db = await hubStore();
  const [stored, runs, query] = await Promise.all([readHub(db).catch(()=>null),recentRuns(db).catch(()=>null),searchParams]);
  if (!stored) return <section className={styles.members}>
    <Link href="/admin">Zur Administration</Link><h1>KI-Unternehmenszentrale</h1>
    <p role="alert">Die KI-Unternehmenszentrale konnte gerade nicht geladen werden.</p>
  </section>;
  const { config, revision } = stored;
  const agents = agentsFor(config);
  const selectedAgent = agents.find(agent=>agent.id===query.agent);
  const selectedProvider = typeof query.anbieter==='string' && providerId(query.anbieter)
    ? config.providers.find(provider=>provider.id===query.anbieter) : undefined;
  const usage = selectedAgent||selectedProvider ? await readMonthlyUsage(db).catch(()=>null) : null;
  const candidates = catalogue(config);
  const choices = (filtered: typeof candidates) => filtered.map(({key,provider,model})=>({key,label:provider.name+' · '+model.name}));
  const agentChoices = choices(candidates.filter(({provider})=>provider.enabled));
  const eligibleCandidates = candidates.filter(({provider,model})=>permitted(provider,model,'public'));
  const comparisonChoices = choices(eligibleCandidates);
  const externalProviders = [...new Map(eligibleCandidates.filter(({provider})=>provider.kind!=='local')
    .map(({provider})=>[provider.id,{id:provider.id,name:provider.name}])).values()];

  return <section className={`${styles.members} ${local.hub}`}>
    <Link href="/admin">Zur Administration</Link>
    <h1>KI-Unternehmenszentrale</h1>
    <nav className={styles.materialActions} aria-label="KI-Unternehmenszentrale">
      <Link href={businessOverviewPath}>Kennzahlen</Link>
      <Link href={businessAnalystPath}>Business-Analyst</Link>
      <Link href={tasksPath}>Aufgaben &amp; Freigaben</Link>
      <Link href={schedulesPath}>Laufplanung</Link>
      <a href="#ki-team">Mein KI-Team</a>
      <Link href={knowledgePath}>Unternehmenswissen</Link>
      <a href="#anbieter">KI-Schnittstellen</a>
      <a href="#modellvergleich">Modellvergleich</a>
      <a href="#verlauf">Aktivitätsprotokoll</a>
    </nav>
    {typeof query.meldung==='string' && <p role="status" className={styles.notice}>{query.meldung.slice(0,240)}</p>}

    <section id="ki-team" className={styles.view} aria-labelledby="team-titel">
      <h2 id="team-titel">Mein KI-Team</h2>
      <p>Hier legst du Aufgaben, Modelle und monatliche Aufruflimits fest. Jeder gestartete Modellversuch zählt, auch wenn das Modell keine Antwort liefert. Gezählt wird pro Schweizer Kalendermonat.</p>
      {selectedAgent && <AgentForm key={selectedAgent.id+revision} id={selectedAgent.id} settings={selectedAgent.settings} revision={revision} options={agentChoices} used={usage ? usage.agent.get(selectedAgent.id)??0 : null}/>}
      {selectedAgent && <p><Link href={knowledgePath+'?vorschau='+selectedAgent.id+'#agentenvorschau'}>Freigegebenes Wissen für {selectedAgent.settings.name} ansehen</Link></p>}
      {selectedAgent?.id===businessAnalystAgentId && <p><Link href={businessAnalystPath}>Kennzahlenanalyse öffnen</Link></p>}
      <ul className={local.overview}>
        {agents.map(({id,settings})=><li key={id} className={styles.card}>
          <Link href={hubPath+'?agent='+id+'#ki-team'}>{settings.name}</Link>
          <span>{settings.enabled ? 'Aktiv in der Konfiguration' : 'Deaktiviert'}</span>
        </li>)}
      </ul>
    </section>

    <section id="anbieter" className={styles.view} aria-labelledby="anbieter-titel">
      <h2 id="anbieter-titel">KI-Schnittstellen</h2>
      <p><Link href={hubPath+'?anbieter=neu#anbieter'}>KI-Anbieter hinzufügen</Link></p>
      {(query.anbieter==='neu' || selectedProvider) && <ProviderForm key={query.anbieter+':'+revision} provider={selectedProvider} revision={revision} used={selectedProvider ? usage ? usage.provider.get(selectedProvider.id)??0 : null : 0}/>}
      {config.providers.length ? <ul className={local.overview}>
        {config.providers.map(provider=><li key={provider.id} className={styles.card}>
          <Link href={hubPath+'?anbieter='+provider.id+'#anbieter'}>{provider.name}</Link>
          <span>{providerKinds[provider.kind]} · {provider.enabled ? 'Aktiv' : 'Deaktiviert'}</span>
        </li>)}
      </ul> : <p>Es sind noch keine Anbieter eingerichtet.</p>}
    </section>

    <section id="modellvergleich" className={styles.view} aria-labelledby="vergleich-titel">
      <h2 id="vergleich-titel">Modellvergleich</h2>
      <p>Der Pilot führt lokale und verifizierte kostenlose OpenRouter-Modelle aus. Vertrauliche Aufgaben bleiben bei freigegebenen lokalen Modellen.</p>
      {comparisonChoices.length ? <ModelComparison options={comparisonChoices} revision={revision} externalProviders={externalProviders}/> : <p>Aktiviere einen geeigneten Anbieter und lade seine Modellliste.</p>}
    </section>

    <section id="verlauf" className={styles.view} aria-labelledby="verlauf-titel">
      <h2 id="verlauf-titel">Aktivitätsprotokoll</h2>
      <p><Link href={runLogPath}>Modellaufrufe durchsuchen</Link></p>
      {config.changes.length > 0 && <ul className={local.log}>
        {config.changes.slice(0,15).map(({ at, label },index)=><li key={at+index}><time dateTime={at}>{date.format(new Date(at))}</time> · {label}</li>)}
      </ul>}
      {runs === null ? <p role="alert">Die letzten Modellaufrufe konnten nicht geladen werden.</p>
        : runs.length ? <ul className={local.log}>
          {runs.slice(0,15).map((run,index)=><li key={run.created_at+index}>
            <time dateTime={run.created_at}>{date.format(new Date(run.created_at))}</time> · {run.provider} · {run.model} · {run.ms} ms · {run.success ? 'Antwort erhalten' : 'Fehlgeschlagen'}
          </li>)}
        </ul> : <p>Es gibt noch keine Modellaufrufe.</p>}
    </section>
  </section>;
}
