import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { analystCanIncludeActivity, analystModel, analystMonthName, businessAnalystAgentId, businessFindings } from '../../../../lib/ai-hub/business-analyst';
import { businessOverviewPath, readBusinessOverview } from '../../../../lib/ai-hub/business-overview';
import { hubPath } from '../../../../lib/ai-hub/config';
import { hubStore, readHub } from '../../../../lib/ai-hub/store';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import RunAnalysis from './RunAnalysis';
import { adoptFinding } from '../aufgaben/actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Business-Analyst | RUNA NATURA', robots: {index:false,follow:false},referrer:'no-referrer' };

export default async function BusinessAnalystPage() {
  const [admin,db] = await Promise.all([requireAdminSectionUser(),hubStore()]);
  const [overview,stored] = await Promise.all([readBusinessOverview(admin,3).catch(()=>null),readHub(db).catch(()=>null)]);
  const candidate = stored && analystModel(stored.config);
  const findings = overview ? businessFindings(overview) : [];
  const comparison = overview?.months.slice(-3,-1);
  return <section className={`${styles.members} ${local.hub}`}>
    <Link href={hubPath}>Zur KI-Unternehmenszentrale</Link>
    <h1>Business-Analyst</h1>
    <section className={styles.view} aria-labelledby="hinweise-titel">
      <h2 id="hinweise-titel">Kennzahlenhinweise</h2>
      {comparison?.length===2 && <p>Für Monatsvergleiche werden {analystMonthName(comparison[0].month)} und {analystMonthName(comparison[1].month)} als abgeschlossene Monate betrachtet.</p>}
      {!overview ? <p role="alert">Die Kennzahlen konnten gerade nicht geladen werden.</p>
        : findings.length ? <ul className={local.overview}>{findings.map(finding=><li className={styles.card} key={finding.id}>
          <h3>{finding.title}</h3><p>{finding.evidence}</p><Link href={finding.href}>{finding.link}</Link>
          <form className={styles.materialActions} action={adoptFinding.bind(null,finding.id)}>
            <button className={styles.secondary}>Als Aufgabe übernehmen</button>
          </form>
        </li>)}</ul> : <p>Die geprüften Kennzahlen ergeben derzeit keinen Hinweis.</p>}
      <Link href={businessOverviewPath}>Alle Kennzahlen ansehen</Link>
    </section>

    <section className={styles.view} aria-labelledby="modellanalyse-titel">
      <h2 id="modellanalyse-titel">KI-Analyse der Kennzahlen</h2>
      <p>Das Modell erhält nur Summen, Anzahlen und Monatsangaben. Der Bericht erscheint hier zur Prüfung.</p>
      {overview && stored && candidate
        ? <RunAnalysis key={stored.revision} revision={stored.revision} provider={candidate.provider.name}
          model={candidate.model.name} external={candidate.provider.kind!=='local'} canIncludeActivity={analystCanIncludeActivity(candidate)}/>
        : !stored ? <p role="alert">Die Agentenkonfiguration konnte gerade nicht geladen werden.</p>
        : !overview ? <p>Die Modellanalyse benötigt verfügbare Kennzahlen.</p>
        : <p>Für die Modellanalyse braucht der Business-Analyst eine Aktivierung und ein für interne Daten freigegebenes Modell.{' '}
          <Link href={hubPath+'?agent='+businessAnalystAgentId+'#ki-team'}>Business-Analyst konfigurieren</Link></p>}
    </section>
  </section>;
}
