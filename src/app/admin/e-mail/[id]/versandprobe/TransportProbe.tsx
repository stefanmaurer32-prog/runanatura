'use client';

import { useActionState, useState } from 'react';
import type { ProbeRun, ProbeScenario, ProbeVersion } from '../../../../../lib/email-transport-probe';
import type { TransportResult } from '../../../../../lib/transactional-email-transport';
import { formatCalendarTimestamp } from '../../../../../lib/zurich-calendar';
import styles from '../../../../mitglieder/members.module.css';
import editorStyles from '../../email.module.css';
import { startTransportProbe } from './actions';

const scenarios = {
  accepted: 'Anfrage angenommen',
  throttled: 'Vorübergehend gedrosselt',
  rejected: 'Anfrage abgelehnt',
  timeout: 'Zeitüberschreitung'
};

const historyResults = { accepted: 'Angenommen', throttled: 'Gedrosselt', rejected: 'Abgelehnt', uncertain: 'Unklar' };
const versions = { draft: 'Gespeicherter Entwurf', released: 'Freigegebene Fassung' };

function describeResult(result: TransportResult) {
  switch (result.code) {
    case 'accepted': return 'Simulierter Anbieter hat die Anfrage angenommen.';
    case 'rejected': return 'Simulierter Anbieter hat die Anfrage abgelehnt. Prüfe die Versandangaben.';
    case 'throttled': return result.retryAfter === null ? 'Simulierter Anbieter hat die Anfrage gedrosselt.'
      : `Simulierter Anbieter hat die Anfrage gedrosselt. Neuer Versuch frühestens nach ${result.retryAfter} Sekunden.`;
    case 'uncertain': return 'Ergebnis unklar. Vor einem erneuten Versuch den Versandstatus klären.';
  }
}

export default function TransportProbe({ id, hasRelease, history }: { id: string; hasRelease: boolean; history: ProbeRun[] | null }) {
  const [result, action, pending] = useActionState(startTransportProbe.bind(null, id), null);
  const [version, setVersion] = useState<ProbeVersion>(hasRelease ? 'released' : 'draft');
  const [scenario, setScenario] = useState<ProbeScenario>('accepted');
  return (
    <>
      <form action={action} className={editorStyles.form}>
        <fieldset disabled={pending} className={editorStyles.fields}>
          <div className={editorStyles.columns}>
            <label>Fassung<select name="version" value={version} onChange={event => setVersion(event.target.value as ProbeVersion)}>
              <option value="draft">{versions.draft}</option>
              {hasRelease && <option value="released">{versions.released}</option>}
            </select></label>
            <label>Simulierte Anbieterantwort<select name="scenario" value={scenario} onChange={event => setScenario(event.target.value as ProbeScenario)}>
              {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
          </div>
          <button className={styles.primary} type="submit">{pending ? 'Wird geprüft …' : 'Versandprobe starten'}</button>
        </fieldset>
      </form>
      {result?.kind === 'issues' && <ul className={styles.notice} role="alert">{result.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
      {result?.kind === 'transport' && <section className={styles.view} aria-labelledby="probe-result">
        <h2 id="probe-result">Ergebnis der Versandprobe</h2>
        <p role="status">{describeResult(result.result)}{result.result.httpStatus && ` (HTTP ${result.result.httpStatus})`}</p>
        <p>{versions[result.version]} · {result.subject}</p>
        {!result.logged && <p role="alert">Das Ergebnis konnte gerade nicht im Protokoll gespeichert werden.</p>}
      </section>}
      <section className={styles.view}>
        <h2>Letzte Versandproben</h2>
        {!history ? <p role="alert">Das Protokoll konnte gerade nicht geladen werden.</p>
          : history.length === 0 ? <p>Für diese Vorlage sind noch keine Versandproben protokolliert.</p>
          : <ul>
            {history.map(run => <li key={run.id}>
              {formatCalendarTimestamp(run.created_at)} · {versions[run.version]} · {scenarios[run.scenario]} · {historyResults[run.result_code]}
              {run.http_status && ` (HTTP ${run.http_status})`}
            </li>)}
          </ul>}
      </section>
    </>
  );
}
