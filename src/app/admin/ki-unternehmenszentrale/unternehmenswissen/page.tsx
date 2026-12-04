import type { Metadata } from 'next';
import Link from 'next/link';
import { agentsFor, catalogue, classifications, hubPath, permitted, providerId } from '../../../../lib/ai-hub/config';
import {
  approvedKnowledge, knowledgeCategories, knowledgeContextSize, knowledgePageSize, knowledgePath, knowledgeStatuses,
  listKnowledge, prepareKnowledge, readKnowledgeEntry, type KnowledgeEntry, type KnowledgeFilters
} from '../../../../lib/ai-hub/knowledge';
import { hubStore, readHub } from '../../../../lib/ai-hub/store';
import styles from '../../../mitglieder/members.module.css';
import ModelComparison from '../ModelComparison';
import local from '../hub.module.css';
import { deleteKnowledge, saveKnowledge } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Unternehmenswissen | RUNA NATURA', robots: { index: false, follow: false }, referrer: 'no-referrer' };
const date = new Intl.DateTimeFormat('de-CH',{ dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Zurich' });
const messages = new Map([
  ['gespeichert','Der Wissenseintrag wurde gespeichert.'],
  ['entfernt','Der Wissenseintrag wurde entfernt.'],
  ['ungueltig','Prüfe Titel, Inhalt und Zuordnung.'],
  ['zuordnung','Wähle mindestens einen Agenten für die Freigabe aus.'],
  ['bestaetigen','Bestätige, dass der Eintrag endgültig entfernt werden soll.'],
  ['konflikt','Der Eintrag wurde inzwischen geändert oder entfernt. Prüfe die aktuelle Fassung.'],
  ['fehler','Die Änderung konnte nicht abgeschlossen werden.']
]);
const options = (labels: Record<string,string>)=>Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>);

function EntryForm({ entry, agents }: { entry: KnowledgeEntry | null; agents: ReturnType<typeof agentsFor> }) {
  return <section id="eintrag" className={styles.card} aria-labelledby="eintrag-titel">
    <h2 id="eintrag-titel">{entry ? 'Wissenseintrag bearbeiten' : 'Wissenseintrag anlegen'}</h2>
    <form action={saveKnowledge.bind(null,entry?.id ?? '',entry?.revision ?? 0)} className={local.form}>
      <label>Titel<input name="title" defaultValue={entry?.title} maxLength={140} required /></label>
      <div className={local.columns}>
        <label>Kategorie<select name="category" defaultValue={entry?.category ?? 'unternehmen'}>{options(knowledgeCategories)}</select></label>
        <label>Datenstufe<select name="classification" defaultValue={entry?.classification ?? 'internal'}>{options(classifications)}</select></label>
      </div>
      <label>Inhalt<textarea name="body" defaultValue={entry?.body} maxLength={12000} rows={8} required /></label>
      <label>Quelle oder Herkunft (optional)<input name="source" defaultValue={entry?.source} maxLength={240} /></label>
      <label>Status<select name="status" defaultValue={entry?.status ?? 'draft'}>{options(knowledgeStatuses)}</select></label>
      <fieldset className={local.assignment}>
        <legend>Freigabe für diese Agenten</legend>
        <div className={local.columns}>
          {agents.map(({id,settings})=><label className={local.toggle} key={id}>
            <input type="checkbox" name="agents" value={id} defaultChecked={entry?.agents.includes(id)}/>
            {settings.name}
          </label>)}
        </div>
      </fieldset>
      <button className={styles.primary}>Eintrag speichern</button>
      <Link href={knowledgePath}>Zurück zur Liste</Link>
    </form>
    {entry && <details className={styles.savedPreview}>
      <summary>Wissenseintrag entfernen</summary>
      <form action={deleteKnowledge.bind(null,entry.id,entry.revision)} className={local.form}>
        <label className={local.toggle}><input type="checkbox" name="confirm" required /> Eintrag endgültig entfernen</label>
        <button className={styles.secondary}>Eintrag entfernen</button>
      </form>
    </details>}
  </section>;
}

export default async function KnowledgePage({ searchParams }: {
  searchParams: Promise<{ q?: string; kategorie?: string; status?: string; seite?: string; eintrag?: string; vorschau?: string; meldung?: string }>;
}) {
  const db = await hubStore();
  const params = await searchParams;
  const category = typeof params.kategorie==='string' && Object.hasOwn(knowledgeCategories,params.kategorie)
    ? params.kategorie as KnowledgeFilters['category'] : undefined;
  const status = typeof params.status==='string' && Object.hasOwn(knowledgeStatuses,params.status)
    ? params.status as KnowledgeFilters['status'] : undefined;
  const page = typeof params.seite==='string' && /^[1-9]\d{0,3}$/.test(params.seite) ? Number(params.seite) : 1;
  const query = typeof params.q==='string' ? params.q.trim().slice(0,100) : '';
  const id = typeof params.eintrag==='string' && providerId(params.eintrag) ? params.eintrag : '';
  const [listing, hub, entry] = await Promise.all([
    listKnowledge(db,{query,category,status,page}).catch(()=>null),
    readHub(db).catch(()=>null),
    id ? readKnowledgeEntry(db,id).catch(()=>null) : null
  ]);
  const agents = hub ? agentsFor(hub.config) : [];
  const previewAgent = agents.find(agent=>agent.id===params.vorschau);
  const preview = previewAgent?.settings.enabled ? await approvedKnowledge(db,previewAgent.id).catch(()=>null) : null;
  const context = preview?.length ? prepareKnowledge(preview,'public') : null;
  const candidateChoices = hub && context ? catalogue(hub.config)
    .filter(({provider,model})=>provider.kind==='local' && permitted(provider,model,context.classification))
    .map(({key,provider,model})=>({key,label:provider.name+' · '+model.name})) : [];
  const message = typeof params.meldung==='string' ? messages.get(params.meldung) : undefined;
  const agentNames = new Map<string,string>(agents.map(agent=>[agent.id,agent.settings.name]));
  const pageHref = (page: number) => {
    const params = new URLSearchParams({ seite:String(page) });
    if (query) params.set('q',query);
    if (category) params.set('kategorie',category);
    if (status) params.set('status',status);
    return knowledgePath+'?'+params+'#wissensliste';
  };

  return <section className={`${styles.members} ${local.hub}`}>
    <Link href={hubPath}>Zur KI-Unternehmenszentrale</Link>
    <h1>Unternehmenswissen</h1>
    {message && <p className={styles.notice} role="status">{message}</p>}
    {!hub && <p role="alert">Das KI-Team konnte gerade nicht geladen werden.</p>}
    <div className={styles.materialActions}>
      <Link href={knowledgePath+'?eintrag=neu#eintrag'}>Wissenseintrag anlegen</Link>
      <a href="#agentenvorschau">Agentenvorschau</a>
    </div>
    {hub && (params.eintrag==='neu' || entry) && <EntryForm key={entry ? entry.id+':'+entry.revision : 'neu'} entry={entry} agents={agents} />}
    {id && !entry && <p role="alert">Der gewählte Eintrag ist nicht verfügbar.</p>}

    <section id="wissensliste" className={styles.view} aria-labelledby="wissensliste-titel">
      <h2 id="wissensliste-titel">Wissenseinträge</h2>
      <form method="get" action={knowledgePath+'#wissensliste'} className={local.form}>
        <label>Unternehmenswissen durchsuchen<input type="search" name="q" defaultValue={query} maxLength={100} /></label>
        <div className={local.columns}>
          <label>Kategorie filtern<select name="kategorie" defaultValue={category??''}><option value="">Alle Kategorien</option>{options(knowledgeCategories)}</select></label>
          <label>Status filtern<select name="status" defaultValue={status??''}><option value="">Alle Status</option>{options(knowledgeStatuses)}</select></label>
        </div>
        <button className={styles.secondary}>Suchen</button>
      </form>
      {!listing ? <p role="alert">Die Wissenseinträge konnten gerade nicht geladen werden.</p>
        : listing.rows.length ? <ul className={local.overview}>{listing.rows.map(item=><li key={item.id} className={styles.card}>
          <Link href={knowledgePath+'?eintrag='+item.id+'#eintrag'}>{item.title}</Link>
          <span>{knowledgeStatuses[item.status]} · {knowledgeCategories[item.category]} · {classifications[item.classification]}</span>
          <span>{item.agents.length ? item.agents.map(id=>agentNames.get(id)??id).join(', ') : 'Keine Agentenzuordnung'}</span>
          <span><time dateTime={item.updated_at}>{date.format(new Date(item.updated_at))}</time></span>
        </li>)}</ul> : <p>Für diese Auswahl gibt es keine Einträge.</p>}
      {listing && (page > 1 || page*knowledgePageSize < listing.count) && <nav className={styles.materialActions} aria-label="Seiten der Wissenseinträge">
        {page>1 && <Link href={pageHref(page-1)}>Vorherige Seite</Link>}
        {page*knowledgePageSize<listing.count && <Link href={pageHref(page+1)}>Nächste Seite</Link>}
      </nav>}
    </section>

    {hub && <section id="agentenvorschau" className={styles.view} aria-labelledby="agentenvorschau-titel">
      <h2 id="agentenvorschau-titel">Wissensvorschau für einen Agenten</h2>
      <form method="get" action={knowledgePath+'#agentenvorschau'} className={local.form}>
        <label>Agent für die Vorschau<select name="vorschau" defaultValue={previewAgent?.id??''} required>
          <option value="">Agent auswählen</option>
          {agents.map(({id,settings})=><option key={id} value={id}>{settings.name}</option>)}
        </select></label>
        <button className={styles.secondary}>Vorschau anzeigen</button>
      </form>
      {previewAgent && <>
        <h3>{previewAgent.settings.name}</h3>
        {!previewAgent.settings.enabled ? <p>Dieser Agent ist deaktiviert. Du kannst ihn unter <Link href={hubPath+'?agent='+previewAgent.id+'#ki-team'}>Mein KI-Team</Link> aktivieren.</p>
        : preview===null ? <p role="alert">Die Wissensvorschau konnte gerade nicht geladen werden.</p>
        : !preview.length ? <p>Für diesen Agenten liegt derzeit kein freigegebener Wissenseintrag vor.</p>
        : <>
          <p>Die Vorschau zeigt bis zu {knowledgeContextSize} zuletzt aktualisierte Freigaben. Beim lokalen Modelltest werden daraus Auszüge verwendet.</p>
          <ul className={local.overview}>{preview.map(item=><li className={styles.card} key={item.id}>
            <Link href={knowledgePath+'?eintrag='+item.id+'#eintrag'}>{item.title}</Link>
            <span>{knowledgeCategories[item.category]} · {classifications[item.classification]}</span>
            {item.source && <span>{item.source}</span>}
          </li>)}</ul>
          <h3>Aufgabe mit freigegebenem Wissen lokal testen</h3>
          {hub && candidateChoices.length ? <ModelComparison key={previewAgent.id} options={candidateChoices} revision={hub.revision} knowledgeAgent={previewAgent.id}/>
            : <p>Für diese Freigaben braucht es einen lokalen Anbieter mit passender Datenstufe unter <Link href={hubPath+'#anbieter'}>KI-Schnittstellen</Link>.</p>}
        </>}
      </>}
    </section>}
  </section>;
}
