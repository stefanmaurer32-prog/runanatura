import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { emailTestQueuePath } from '../../../../lib/email-test-queue';
import { readProbeLog } from '../../../../lib/email-transport-probe';
import { probeLogPath, probeResults, probeScenarios, probeVersions } from '../../../../lib/email-transport-probe-labels';
import { formatCalendarTimestamp } from '../../../../lib/zurich-calendar';
import styles from '../../../mitglieder/members.module.css';
import editorStyles from '../email.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Versandprotokoll | RUNA NATURA', robots: { index: false, follow: false } };

const periods = { '7': 'Letzte 7 Tage', '30': 'Letzte 30 Tage', '90': 'Letzte 90 Tage' } as const;
type Search = Record<string, string | string[] | undefined>;

function knownKey<T extends object>(value: Search[string], options: T) {
  return typeof value === 'string' && Object.hasOwn(options, value) ? value as keyof T & string : undefined;
}

export default async function ProbeLogPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [search, { supabase }] = await Promise.all([searchParams, requireAdminSectionUser()]);
  const templateId = typeof search.vorlage === 'string' && isLessonId(search.vorlage) ? search.vorlage : undefined;
  if (search.vorlage !== undefined && !templateId) notFound();

  const result = knownKey(search.ergebnis, probeResults);
  const version = knownKey(search.fassung, probeVersions);
  const period = knownKey(search.zeitraum, periods);
  const page = typeof search.seite === 'string' && /^[1-9]\d{0,3}$/.test(search.seite) ? Number(search.seite) : 1;
  const since = period ? new Date(Date.now() - Number(period) * 86_400_000).toISOString() : undefined;
  const log = await readProbeLog(supabase, { page, result, version, since, templateId }).catch(() => null);
  const title = templateId ? log?.templates.get(templateId)?.title : undefined;

  function logHref(pageNumber = 1, clearFilters = false) {
    const query = new URLSearchParams();
    if (templateId) query.set('vorlage', templateId);
    if (!clearFilters) {
      if (result) query.set('ergebnis', result);
      if (version) query.set('fassung', version);
      if (period) query.set('zeitraum', period);
      if (pageNumber > 1) query.set('seite', String(pageNumber));
    }
    return query.size ? `${probeLogPath}?${query}` : probeLogPath;
  }

  return (
    <section className={styles.members}>
      <Link href="/admin/e-mail">Zur E-Mail-Verwaltung</Link>
      <h1>Versandprotokoll</h1>
      <p className={styles.notice}>Hier siehst du die Ergebnisse simulierter Versandproben. Planung und Testprüfung von Versandregeln findest du in der Testwarteschlange.</p>
      <nav className={styles.materialActions} aria-label="Versandprüfung">
        <Link href={emailTestQueuePath}>Testwarteschlange</Link>
        {templateId && <Link href={probeLogPath}>Proben aller Vorlagen</Link>}
      </nav>
      {templateId && <p>Vorlage · {title ?? 'Vorlage nicht verfügbar'}</p>}
      <form action={probeLogPath} method="get" className={editorStyles.form}>
        {templateId && <input type="hidden" name="vorlage" value={templateId} />}
        <fieldset className={editorStyles.fields}>
          <div className={editorStyles.columns}>
            <label>Ergebnis<select name="ergebnis" defaultValue={result ?? ''}>
              <option value="">Alle Ergebnisse</option>
              {Object.entries(probeResults).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Fassung<select name="fassung" defaultValue={version ?? ''}>
              <option value="">Alle Fassungen</option>
              {Object.entries(probeVersions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Zeitraum<select name="zeitraum" defaultValue={period ?? ''}>
              <option value="">Gesamter Zeitraum</option>
              {Object.entries(periods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
          </div>
          <div className={styles.materialActions}>
            <button className={styles.primary} type="submit">Filtern</button>
            {(result || version || period) && <Link href={logHref(1, true)}>Filter zurücksetzen</Link>}
          </div>
        </fieldset>
      </form>
      {!log ? <p role="alert">Das Versandprotokoll konnte gerade nicht geladen werden.</p>
        : log.runs.length === 0 ? <p>Für diese Auswahl sind keine Versandproben protokolliert.</p>
        : <ul className={styles.materialCards} aria-label="Protokollierte Versandproben">
          {log.runs.map(run => {
            const template = log.templates.get(run.template_id);
            return <li className={styles.card} key={run.id}>
              <div className={styles.materialHeader}>
                <h2>{template?.title ?? 'Vorlage nicht verfügbar'}</h2>
                <span className={styles.materialStatus}>{probeResults[run.result_code]}</span>
              </div>
              <p><time dateTime={run.created_at}>{formatCalendarTimestamp(run.created_at)}</time> · {probeVersions[run.version]}</p>
              <p>Testfall · {probeScenarios[run.scenario]}{run.http_status && ` · HTTP ${run.http_status}`}</p>
              {run.retry_after !== null && <p>Simulierte Wartezeit · {run.retry_after} Sekunden</p>}
              {template?.trashed_at ? <p>Vorlage im Papierkorb</p>
                : template && <Link href={`/admin/e-mail/${template.id}/versandprobe`}>Versandprobe zur Vorlage öffnen</Link>}
            </li>;
          })}
        </ul>}
      {log && (page > 1 || (page < 9999 && log.hasNext)) && <nav className={styles.materialActions} aria-label="Seiten">
        {page > 1 && <Link href={logHref(page - 1)}>Vorherige Seite</Link>}
        <span>Seite {page}</span>
        {page < 9999 && log.hasNext && <Link href={logHref(page + 1)}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}
